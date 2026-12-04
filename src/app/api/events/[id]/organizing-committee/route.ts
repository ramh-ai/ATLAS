import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManageEvent, canReadEventsAdmin, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";

const addOrgMemberSchema = z.object({
  name: z.string().min(2, "Nom requis"),
  email: z.string().email("E-mail invalide"),
  affiliation: z.string().min(2, "Affiliation requise"),
  role: z.enum(["PRESIDENT", "TREASURER", "LOGISTICS", "COMMUNICATION", "VOLUNTEER"]).default("LOGISTICS"),
});

const ROLE_LABELS: Record<string, string> = {
  PRESIDENT: "Président(e) du comité d'organisation",
  TREASURER: "Trésorier(ère)",
  LOGISTICS: "Responsable logistique",
  COMMUNICATION: "Responsable communication",
  VOLUNTEER: "Bénévole (pointage & accueil)",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  if (!canReadEventsAdmin(auth.user.globalRole)) return forbiddenResponse();

  const { id } = await context.params;
  const members = await prisma.organizingCommitteeMember.findMany({
    where: { eventId: id },
    orderBy: [{ role: "asc" }, { invitedAt: "asc" }],
  });

  return NextResponse.json({ members });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  if (!canManageEvent(auth.user, event)) return forbiddenResponse();

  const body = await req.json();
  const parsed = addOrgMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Données invalides." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existing = await prisma.organizingCommitteeMember.findUnique({
    where: { eventId_email: { eventId: event.id, email } },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Ce membre appartient déjà au comité d'organisation." },
      { status: 409 }
    );
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });

  const member = await prisma.organizingCommitteeMember.create({
    data: {
      eventId: event.id,
      userId: existingUser?.id ?? null,
      email,
      name: parsed.data.name.trim(),
      affiliation: parsed.data.affiliation.trim(),
      role: parsed.data.role,
      inviteAcceptedAt: existingUser ? new Date() : null,
    },
  });

  // Volunteers get a free registration automatically if event is already published
  if (member.role === "VOLUNTEER" && event.status === "PUBLISHED") {
    await prisma.registration.upsert({
      where: { eventId_email: { eventId: event.id, email } },
      create: {
        eventId: event.id,
        userId: existingUser?.id ?? null,
        fullName: member.name,
        email,
        affiliation: member.affiliation,
        category: "VOLUNTEER",
        attendanceMode: "IN_PERSON",
        feeAmount: 0,
        isExempt: true,
        gdprConsent: true,
        gdprConsentAt: new Date(),
        paymentStatus: "PAID",
        transactionRef: "EXEMPT-VOLUNTEER",
        idempotencyKey: `vol-reg-${event.id}-${email}`,
        paidAt: new Date(),
      },
      update: {},
    });
  }

  await recordAudit({
    actorId: auth.user.id,
    action: "ORGANIZING_COMMITTEE_MEMBER_ADDED",
    entityType: "Event",
    entityId: event.id,
    after: { email, role: member.role },
  });

  await notifyUserAndEmail({
    userId: existingUser?.id ?? null,
    email,
    title: `Comité d'organisation — ${event.title}`,
    message: `Bonjour ${member.name}, vous avez été désigné(e) "${ROLE_LABELS[member.role]}" pour "${event.title}".`,
    link: `/admin/events/${event.id}`,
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
  if (!event) return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  if (!canManageEvent(auth.user, event)) return forbiddenResponse();

  const memberId = req.nextUrl.searchParams.get("memberId");
  if (!memberId) {
    return NextResponse.json({ error: "memberId requis." }, { status: 400 });
  }

  await prisma.organizingCommitteeMember.deleteMany({
    where: { id: memberId, eventId: event.id },
  });

  return NextResponse.json({ ok: true });
}
