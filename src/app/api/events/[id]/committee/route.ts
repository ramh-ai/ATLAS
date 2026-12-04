import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManageEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";

const addMemberSchema = z.object({
  name: z.string().min(2, "Nom requis"),
  email: z.string().email("E-mail invalide"),
  affiliation: z.string().min(2, "Affiliation requise"),
  isExternal: z.boolean().default(false),
  role: z.enum(["PRESIDENT", "EVALUATOR"]).default("EVALUATOR"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }

  if (!canManageEvent(auth.user, event)) {
    return forbiddenResponse();
  }

  const body = await req.json();
  const parsed = addMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Données invalides." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existing = await prisma.committeeMember.findUnique({
    where: { eventId_email: { eventId: event.id, email } },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Ce membre appartient déjà au comité scientifique de cette manifestation." },
      { status: 409 }
    );
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });

  const member = await prisma.committeeMember.create({
    data: {
      eventId: event.id,
      userId: existingUser?.id ?? null,
      email,
      name: parsed.data.name.trim(),
      affiliation: parsed.data.affiliation.trim(),
      isExternal: parsed.data.isExternal,
      role: parsed.data.role,
      inviteAcceptedAt: existingUser && !parsed.data.isExternal ? new Date() : null,
    },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: "COMMITTEE_MEMBER_INVITED",
    entityType: "Event",
    entityId: event.id,
    metadata: { email, role: member.role, isExternal: member.isExternal },
  });

  await notifyUserAndEmail({
    userId: existingUser?.id ?? null,
    email,
    title: `Invitation au comité scientifique — ${event.title}`,
    message: `Bonjour ${member.name}, vous êtes invité(e) en qualité de ${
      member.role === "PRESIDENT" ? "Président(e)" : "Évaluateur(rice)"
    } du comité scientifique de "${event.title}". Utilisez le lien ci-dessous pour accéder directement à votre espace.`,
    link: `/invite/${member.inviteToken}`,
  });

  return NextResponse.json({ member }, { status: 201 });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }
  if (!canManageEvent(auth.user, event)) {
    return forbiddenResponse();
  }

  const memberId = req.nextUrl.searchParams.get("memberId");
  if (!memberId) {
    return NextResponse.json({ error: "memberId requis." }, { status: 400 });
  }

  await prisma.committeeMember.deleteMany({
    where: { id: memberId, eventId: event.id },
  });

  return NextResponse.json({ ok: true });
}
