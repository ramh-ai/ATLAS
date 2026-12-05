import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManageEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const revokeSchema = z.object({ reason: z.string().min(3, "Motif requis") });

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const doc = await prisma.generatedDocument.findUnique({
    where: { id },
    include: { event: true },
  });
  if (!doc) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  if (!canManageEvent(auth.user, doc.event)) return forbiddenResponse();

  const parsed = revokeSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Motif requis." }, { status: 400 });
  }

  const updated = await prisma.generatedDocument.update({
    where: { id: doc.id },
    data: {
      status: "REVOKED",
      revokedAt: new Date(),
      revokeReason: parsed.data.reason.trim(),
    },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: "DOCUMENT_QR_REVOKED",
    entityType: "GeneratedDocument",
    entityId: doc.id,
    before: { status: doc.status },
    after: { status: "REVOKED" },
    reason: parsed.data.reason.trim(),
  });

  return NextResponse.json({ ok: true, document: updated });
}
