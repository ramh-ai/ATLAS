import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { canManageEvent, forbiddenResponse } from "@/lib/rbac";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  const { id } = await context.params;
  const doc = await prisma.generatedDocument.findUnique({
    where: { id },
    include: { event: true },
  });
  if (!doc) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });

  const isBeneficiary =
    doc.targetUserId === user.id ||
    doc.targetEmail?.toLowerCase() === user.email.toLowerCase();
  if (!isBeneficiary && !canManageEvent(user, doc.event)) {
    return forbiddenResponse();
  }

  const code = doc.qrCode || doc.verificationCode;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const buffer = await QRCode.toBuffer(`${appUrl}/verify/${encodeURIComponent(code)}`, {
    width: 360,
    margin: 2,
  });

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${code}.png"`,
    },
  });
}
