import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canScanBadgesForEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { consumeRateLimit } from "@/lib/rate-limit";
import { extractQrCode, verifyOpaqueQrCode } from "@/lib/qr";
import { recordAudit } from "@/lib/audit";

const scanSchema = z.object({ code: z.string().min(3) });

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id: eventId } = await context.params;
  if (!consumeRateLimit(`${auth.user.id}:${eventId}:${req.headers.get("x-forwarded-for") || "local"}`)) {
    await recordAudit({
      actorId: auth.user.id,
      action: "QR_SCAN_RATE_LIMITED",
      entityType: "Event",
      entityId: eventId,
      metadata: { ip: req.headers.get("x-forwarded-for") || "local" },
    });
    return NextResponse.json({ error: "Trop de tentatives. Réessayez dans une minute." }, { status: 429 });
  }

  if (!(await canScanBadgesForEvent(auth.user, eventId))) {
    await recordAudit({
      actorId: auth.user.id,
      action: "QR_SCAN_FORBIDDEN",
      entityType: "Event",
      entityId: eventId,
      metadata: { reason: "missing scan role" },
    });
    return forbiddenResponse("Seul le personnel ATS ou un bénévole affecté à cet événement peut scanner.");
  }

  const parsed = scanSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Code QR invalide." }, { status: 400 });
  }

  const code = extractQrCode(parsed.data.code);
  const doc = await prisma.generatedDocument.findFirst({
    where: { eventId, OR: [{ qrCode: code }, { verificationCode: code }] },
    include: {
      event: true,
      registration: true,
      submission: {
        include: {
          sessionPresentations: {
            include: { session: true },
          },
        },
      },
    },
  });

  if (!doc) {
    await recordAudit({
      actorId: auth.user.id,
      action: "QR_SCAN_INVALID",
      entityType: "Event",
      entityId: eventId,
      metadata: { codeHint: code.slice(0, 12), reason: "document not found" },
    });
    return NextResponse.json({ error: "QR non reconnu pour cette manifestation." }, { status: 404 });
  }

  if (doc.status === "REVOKED") {
    await recordAudit({
      actorId: auth.user.id,
      action: "QR_SCAN_REVOKED",
      entityType: "GeneratedDocument",
      entityId: doc.id,
      metadata: { eventId, reason: doc.revokeReason },
    });
    return NextResponse.json({ error: "Ce QR a été révoqué.", result: "REFUSED", alreadyCheckedIn: false }, { status: 410 });
  }

  if (doc.qrCode && !verifyOpaqueQrCode(doc.qrCode)) {
    await recordAudit({
      actorId: auth.user.id,
      action: "QR_SCAN_SIGNATURE_INVALID",
      entityType: "GeneratedDocument",
      entityId: doc.id,
      metadata: { eventId },
    });
    return NextResponse.json({ error: "Signature QR invalide.", result: "REFUSED", alreadyCheckedIn: false }, { status: 401 });
  }

  await prisma.generatedDocument.update({
    where: { id: doc.id },
    data: { scansCount: { increment: 1 } },
  });

  const role = doc.holderRole || (
    doc.registration ? "PARTICIPANT" :
      doc.submission ? "AUTHOR" :
        "PARTICIPANT"
  );

  let personName = doc.targetName;
  let category: string | null = doc.registration?.category || null;
  let paymentStatus: string | null = doc.registration?.paymentStatus || null;
  let alreadyCheckedIn = false;
  let session: { title: string; roomCode: string | null; visioUrl: string | null; startTime: string; endTime: string } | null = null;

  if (doc.registration) {
    if (doc.registration.paymentStatus !== "PAID") {
      await recordAudit({
        actorId: auth.user.id,
        action: "QR_SCAN_REFUSED_UNPAID",
        entityType: "GeneratedDocument",
        entityId: doc.id,
        metadata: { eventId, paymentStatus: doc.registration.paymentStatus },
      });
      return NextResponse.json({
        person: { name: doc.registration.fullName, affiliation: doc.registration.affiliation },
        role,
        category,
        paymentStatus,
        session: null,
        result: "REFUSED",
        alreadyCheckedIn: false,
      }, { status: 402 });
    }
    alreadyCheckedIn = Boolean(doc.registration.checkedInAt);
    if (!alreadyCheckedIn) {
      await prisma.registration.update({
        where: { id: doc.registration.id },
        data: { checkedInAt: new Date(), checkedInById: auth.user.id },
      });
    }
  }

  if (doc.submission) {
    if (doc.submission.status === "WITHDRAWN_UNPAID") {
      await recordAudit({
        actorId: auth.user.id,
        action: "QR_SCAN_REFUSED_RG08",
        entityType: "GeneratedDocument",
        entityId: doc.id,
        metadata: { eventId, reason: "WITHDRAWN_UNPAID" },
      });
      return NextResponse.json({
        person: { name: personName, affiliation: null },
        role,
        category: null,
        paymentStatus: null,
        session,
        result: "REFUSED",
        alreadyCheckedIn: false,
      }, { status: 410 });
    }
    const presentation = doc.submission.sessionPresentations.find((p) => p.session);
    if (presentation) {
      session = {
        title: presentation.session.title,
        roomCode: presentation.session.roomCode,
        visioUrl: presentation.session.visioUrl,
        startTime: presentation.session.startTime.toISOString(),
        endTime: presentation.session.endTime.toISOString(),
      };
    }
  }

  await recordAudit({
    actorId: auth.user.id,
    action: alreadyCheckedIn ? "QR_SCAN_ALREADY_CHECKED_IN" : "QR_SCAN_CHECKED_IN",
    entityType: "GeneratedDocument",
    entityId: doc.id,
    after: { eventId, role, alreadyCheckedIn },
  });

  return NextResponse.json({
    person: { name: personName, affiliation: doc.registration?.affiliation || null },
    role,
    category,
    paymentStatus,
    session,
    result: alreadyCheckedIn ? "ALREADY_CHECKED_IN" : "CHECKED_IN",
    alreadyCheckedIn,
  });
}
