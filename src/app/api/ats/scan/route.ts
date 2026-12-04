import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canScanBadgesForEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const scanSchema = z.object({
  code: z.string().min(3, "Code QR requis"),
});

function extractVerificationCode(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/verify\/([^/?#]+)/i);
  return match ? match[1] : trimmed;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = scanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Code QR invalide." }, { status: 400 });
  }

  const code = extractVerificationCode(parsed.data.code);

  const doc = await prisma.generatedDocument.findUnique({
    where: { verificationCode: code },
    include: {
      event: { select: { id: true, title: true, slug: true } },
      registration: true,
    },
  });

  if (!doc || !doc.registration) {
    if (!(await canScanBadgesForEvent(auth.user))) {
      return forbiddenResponse("Seul le personnel ATS (A3), l'organisateur ou un bénévole peut scanner les badges.");
    }
    return NextResponse.json(
      { valid: false, error: `Badge introuvable pour le code "${code}".` },
      { status: 404 }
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
        error: `Inscription trouvée (${reg.fullName}), mais paiement non réglé (${reg.paymentStatus}).`,
        registration: reg,
      },
      { status: 402 }
    );
  }

  const alreadyCheckedIn = Boolean(reg.checkedInAt);
  const updatedReg = alreadyCheckedIn
    ? reg
    : await prisma.registration.update({
        where: { id: reg.id },
        data: {
          checkedInAt: new Date(),
          checkedInById: auth.user.id,
        },
      });

  if (!alreadyCheckedIn) {
    await recordAudit({
      actorId: auth.user.id,
      action: "ATS_BADGE_SCANNED",
      entityType: "Registration",
      entityId: reg.id,
      metadata: { verificationCode: code, eventId: doc.eventId },
    });
  }

  return NextResponse.json({
    valid: true,
    alreadyCheckedIn,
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
