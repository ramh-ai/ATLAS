import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canScanBadges, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { generateCertificatePdf } from "@/lib/pdf";
import { uploadBuffer } from "@/lib/storage";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";

const issueSchema = z.object({
  registrationId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = issueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "registrationId requis." }, { status: 400 });
  }

  const reg = await prisma.registration.findUnique({
    where: { id: parsed.data.registrationId },
    include: { event: true, documents: true },
  });

  if (!reg) {
    return NextResponse.json({ error: "Inscription introuvable." }, { status: 404 });
  }

  const isOwner = reg.userId === auth.user.id || reg.email.toLowerCase() === auth.user.email.toLowerCase();
  if (!isOwner && !canScanBadges(auth.user.globalRole)) {
    return forbiddenResponse();
  }

  // IN05: Attendance certificate issued ONLY to attendees marked present
  if (reg.paymentStatus !== "PAID" || !reg.checkedInAt) {
    return NextResponse.json(
      {
        error:
          "L'attestation de présence (IN05) ne peut être émise qu'après paiement et pointage de présence effectif par le service ATS.",
      },
      { status: 400 }
    );
  }

  const existing = reg.documents.find((d) => d.type === "CERTIFICATE");
  if (existing) {
    return NextResponse.json({ document: existing, alreadyIssued: true });
  }

  const certCode = `CERT-${reg.event.slug.toUpperCase().slice(0, 8)}-${reg.id.slice(-5).toUpperCase()}`;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001";
  const verifyUrl = `${appUrl}/verify/${certCode}`;

  const categoryLabels: Record<string, string> = {
    PRESENTER: "Communicant",
    LISTENER: "Auditeur",
    STUDENT: "Étudiant",
  };

  const pdfBuf = await generateCertificatePdf({
    eventTitle: reg.event.title,
    eventDates: `${new Date(reg.event.startDate).toLocaleDateString("fr-FR")} - ${new Date(
      reg.event.endDate
    ).toLocaleDateString("fr-FR")}`,
    venue: reg.event.venue,
    participantName: reg.fullName,
    affiliation: reg.affiliation,
    categoryLabel: categoryLabels[reg.category] || reg.category,
    verificationCode: certCode,
    verifyUrl,
  });

  const fileKey = `documents/${reg.eventId}/${certCode}.pdf`;
  await uploadBuffer(fileKey, pdfBuf, "application/pdf");

  const doc = await prisma.generatedDocument.create({
    data: {
      eventId: reg.eventId,
      type: "CERTIFICATE",
      targetName: reg.fullName,
      targetEmail: reg.email,
      verificationCode: certCode,
      fileKey,
      registrationId: reg.id,
    },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: "CERTIFICATE_ISSUED",
    entityType: "GeneratedDocument",
    entityId: doc.id,
    metadata: { verificationCode: certCode, registrationId: reg.id },
  });

  await notifyUserAndEmail({
    userId: reg.userId,
    email: reg.email,
    title: `Attestation de présence disponible (${certCode}) — ${reg.event.title}`,
    message: `Votre attestation officielle de participation a été générée (code de vérification : ${certCode}).`,
    link: `/verify/${certCode}`,
  });

  return NextResponse.json({ document: doc }, { status: 201 });
}
