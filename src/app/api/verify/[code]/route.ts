import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { extractQrCode, verifyOpaqueQrCode } from "@/lib/qr";
import { consumeRateLimit } from "@/lib/rate-limit";
import { recordAudit } from "@/lib/audit";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await context.params;
  const code = extractQrCode(decodeURIComponent(rawCode));
  if (!consumeRateLimit(`verify:${req.headers.get("x-forwarded-for") || "public"}:${code}`, 60)) {
    return NextResponse.json({ valid: false, error: "Trop de tentatives." }, { status: 429 });
  }

  const doc = await prisma.generatedDocument.findFirst({
    where: { OR: [{ qrCode: code }, { verificationCode: code }] },
    select: {
      id: true,
      type: true,
      targetName: true,
      holderRole: true,
      status: true,
      qrCode: true,
      createdAt: true,
      event: { select: { id: true, title: true } },
    },
  });

  if (!doc || doc.status === "REVOKED") {
    if (doc) {
      await recordAudit({
        action: "PUBLIC_QR_VERIFY_REVOKED",
        entityType: "GeneratedDocument",
        entityId: doc.id,
        metadata: { eventId: doc.event.id },
      });
    }
    return NextResponse.json({
      valid: false,
      docType: null,
      holderName: null,
      role: null,
      event: null,
      issuedAt: null,
    });
  }

  if (doc.qrCode && !verifyOpaqueQrCode(doc.qrCode)) {
    await recordAudit({
      action: "PUBLIC_QR_VERIFY_SIGNATURE_INVALID",
      entityType: "GeneratedDocument",
      entityId: doc.id,
      metadata: { eventId: doc.event.id },
    });
    return NextResponse.json({ valid: false, error: "Signature QR invalide." }, { status: 401 });
  }

  if (doc.status === "VALID" && doc.id) {
    await recordAudit({
      action: "PUBLIC_QR_VERIFY",
      entityType: "GeneratedDocument",
      entityId: doc.id,
      metadata: { eventId: doc.event.id, valid: true },
    });
  }

  return NextResponse.json({
    valid: true,
    docType: doc.type,
    holderName: doc.targetName,
    role: doc.holderRole,
    event: doc.event.title,
    issuedAt: doc.createdAt,
  });
}
