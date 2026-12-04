import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManageProgramme, canReadEventsAdmin, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { notifyUserAndEmail } from "@/lib/email";

const invitedSchema = z.object({
  name: z.string().min(2, "Nom requis"),
  email: z.string().email("E-mail invalide"),
  affiliation: z.string().min(2, "Affiliation requise"),
  bio: z.string().optional().nullable(),
  topic: z.string().optional().nullable(),
  mode: z.enum(["IN_PERSON", "REMOTE"]).default("IN_PERSON"),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  if (!canReadEventsAdmin(auth.user.globalRole)) return forbiddenResponse();

  const { id } = await context.params;
  const invitedSpeakers = await prisma.invitedSpeaker.findMany({
    where: { eventId: id },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ invitedSpeakers });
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
  if (!canManageProgramme(auth.user, event)) return forbiddenResponse();

  const body = await req.json();
  const parsed = invitedSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Données invalides." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existing = await prisma.invitedSpeaker.findUnique({
    where: { eventId_email: { eventId: event.id, email } },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Ce conférencier invité existe déjà pour cette manifestation." },
      { status: 409 }
    );
  }

  // Automatic free registration for invited speaker
  const attendanceMode = parsed.data.mode === "REMOTE" ? "ONLINE" : "IN_PERSON";
  const onlineToken =
    attendanceMode === "ONLINE"
      ? `online-${event.id.slice(-6)}-${Math.random().toString(36).slice(2, 10)}`
      : null;

  const registration = await prisma.registration.upsert({
    where: { eventId_email: { eventId: event.id, email } },
    create: {
      eventId: event.id,
      fullName: parsed.data.name.trim(),
      email,
      affiliation: parsed.data.affiliation.trim(),
      category: "INVITED",
      attendanceMode,
      feeAmount: 0,
      isExempt: true,
      gdprConsent: true,
      gdprConsentAt: new Date(),
      paymentStatus: "PAID",
      transactionRef: "EXEMPT-INVITED",
      idempotencyKey: `inv-reg-${event.id}-${email}`,
      onlineCheckinToken: onlineToken,
      paidAt: new Date(),
    },
    update: {
      category: "INVITED",
      isExempt: true,
      feeAmount: 0,
      paymentStatus: "PAID",
    },
  });

  const speaker = await prisma.invitedSpeaker.create({
    data: {
      eventId: event.id,
      name: parsed.data.name.trim(),
      email,
      affiliation: parsed.data.affiliation.trim(),
      bio: parsed.data.bio?.trim() || null,
      topic: parsed.data.topic?.trim() || null,
      mode: parsed.data.mode,
      registrationId: registration.id,
    },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: "INVITED_SPEAKER_ADDED",
    entityType: "Event",
    entityId: event.id,
    after: { speakerId: speaker.id, email, mode: speaker.mode, registrationId: registration.id },
  });

  await notifyUserAndEmail({
    userId: null,
    email,
    title: `Invitation en qualité de conférencier invité — ${event.title}`,
    message: `Bonjour ${speaker.name}, votre inscription gratuite (${speaker.mode === "REMOTE" ? "à distance" : "en présentiel"}) est confirmée pour "${event.title}".${
      onlineToken ? ` Lien personnel de connexion : /api/registrations/online-checkin?token=${onlineToken}` : ""
    }`,
    link: `/events/${event.slug}`,
  });

  revalidatePath(`/events/${event.slug}`);
  return NextResponse.json({ speaker, registration }, { status: 201 });
}
