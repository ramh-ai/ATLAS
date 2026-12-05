import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canScanBadgesForEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { extractQrCode } from "@/lib/qr";
import { issueParticipationCertificate } from "@/lib/participation-certificate";

const scanSchema = z.object({
  code: z.string().min(3, "Code QR requis"),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = scanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Code QR invalide." }, { status: 400 });
  }

  const code = extractQrCode(parsed.data.code);

  const doc = await prisma.generatedDocument.findFirst({
    where: { OR: [{ verificationCode: code }, { qrCode: code }] },
    include: {
      event: { select: { id: true, title: true, slug: true } },
      registration: true,
    },
  });

  if (!doc) {
    return NextResponse.json(
      { valid: false, error: `Badge introuvable pour le code "${code}".` },
      { status: 404 }
    );
  }

  if (doc.status === "REVOKED") {
    await recordAudit({
      actorId: auth.user.id,
      action: "ATS_QR_SCAN_REVOKED",
      entityType: "GeneratedDocument",
      entityId: doc.id,
      reason: doc.revokeReason,
      metadata: { eventId: doc.eventId },
    });
    return NextResponse.json({ valid: false, error: "Ce QR a été révoqué." }, { status: 410 });
  }

  if (doc.type !== "BADGE" || !doc.registration) {
    return NextResponse.json(
      { valid: false, error: "Ce QR n'est pas un badge d'inscription valide." },
      { status: 400 }
    );
  }

  if (!(await canScanBadgesForEvent(auth.user, doc.eventId))) {
    return forbiddenResponse("Seul le personnel ATS (A3), l'organisateur ou un bénévole de cette manifestation peut scanner les badges.");
  }

  const reg = doc.registration;
  if (reg.paymentStatus !== "PAID") {
    return NextResponse.json(
      {
        valid: false,
        error: `Paiement non réglé (${reg.paymentStatus}).`,
      },
      { status: 402 }
    );
  }

  const checkInUpdate = await prisma.registration.updateMany({
    where: { id: reg.id, paymentStatus: "PAID", checkedInAt: null },
    data: { checkedInAt: new Date(), checkedInById: auth.user.id },
  });
  const updatedReg = await prisma.registration.findUnique({
    where: { id: reg.id },
  });
  if (!updatedReg) {
    return NextResponse.json({ valid: false, error: "Inscription introuvable." }, { status: 404 });
  }
  if (updatedReg.paymentStatus !== "PAID") {
    return NextResponse.json(
      { valid: false, error: `Paiement non réglé (${updatedReg.paymentStatus}).` },
      { status: 402 }
    );
  }
  if (!updatedReg.checkedInAt) {
    return NextResponse.json(
      { valid: false, error: "Le pointage n'a pas pu être enregistré. Réessayez." },
      { status: 409 }
    );
  }

  const alreadyCheckedIn = checkInUpdate.count === 0;
  await prisma.generatedDocument.update({
    where: { id: doc.id },
    data: { scansCount: { increment: 1 } },
  });

  if (!alreadyCheckedIn) {
    await recordAudit({
      actorId: auth.user.id,
      action: "ATS_BADGE_SCANNED",
      entityType: "Registration",
      entityId: reg.id,
      metadata: { documentId: doc.id, eventId: doc.eventId },
    });
  }

  let certificate:
    | { id: string; verificationCode: string; alreadyIssued: boolean }
    | undefined;
  let certificateIssueError: string | undefined;
  try {
    const issueResult = await issueParticipationCertificate(updatedReg.id, auth.user.id);
    if (issueResult.status === "issued") {
      certificate = {
        id: issueResult.document.id,
        verificationCode: issueResult.document.verificationCode,
        alreadyIssued: issueResult.alreadyIssued,
      };
    }
  } catch (error) {
    console.error(`[ats/scan] Failed to issue participation certificate for registration ${updatedReg.id}:`, error);
    certificateIssueError = "Le pointage est validé, mais l'attestation n'a pas pu être générée.";
  }

  return NextResponse.json({
    valid: true,
    alreadyCheckedIn,
    certificate,
    certificateIssueError,
    event: doc.event,
    registration: {
      id: updatedReg.id,
      fullName: updatedReg.fullName,
      email: updatedReg.email,
      affiliation: updatedReg.affiliation,
      category: updatedReg.category,
      paymentStatus: updatedReg.paymentStatus,
      transactionRef: updatedReg.transactionRef,
      checkedInAt: updatedReg.checkedInAt,
    },
  });
}
