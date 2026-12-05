import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManageProgramme, canReadEventsAdmin, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { checkSessionRoomConflict, checkSpeakerSimultaneousConflict } from "@/lib/programme";
import { recordAudit } from "@/lib/audit";
import { notifyPublishedSessionMatches } from "@/lib/discovery";

const createSessionSchema = z.object({
  title: z.string().min(3, "Titre de session requis"),
  type: z.enum(["ORAL", "POSTER", "KEYNOTE"]).default("ORAL"),
  themeId: z.string().optional().nullable(),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  roomCode: z.string().optional().nullable(),
  visioUrl: z.string().optional().nullable(),
  chairName: z.string().optional().nullable(),
  chairUserId: z.string().optional().nullable(),
});

const assignPresentationSchema = z.object({
  action: z.enum(["assign_presentation", "remove_presentation", "mark_completed", "publish_session"]),
  sessionId: z.string().min(1),
  submissionId: z.string().optional(),
  invitedSpeakerId: z.string().optional(),
  presentationId: z.string().optional(),
  speakerMode: z.enum(["IN_PERSON", "REMOTE"]).default("IN_PERSON"),
  isCompleted: z.boolean().optional(),
  reason: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  if (!canReadEventsAdmin(auth.user.globalRole)) return forbiddenResponse();

  const { id } = await context.params;
  const sessions = await prisma.session.findMany({
    where: { eventId: id },
    orderBy: { startTime: "asc" },
    include: {
      theme: { select: { id: true, title: true } },
      presentations: {
        orderBy: { sortOrder: "asc" },
        include: {
          invitedSpeaker: true,
          submission: {
            select: {
              id: true,
              number: true,
              title: true,
              status: true,
              presentationType: true,
              authorsJson: true,
            },
          },
        },
      },
    },
  });

  return NextResponse.json({ sessions });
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

  // Branch: presentation assignment or completion
  if (body.action) {
    const parsedAction = assignPresentationSchema.safeParse(body);
    if (!parsedAction.success) {
      return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 });
    }
    const d = parsedAction.data;
    const session = await prisma.session.findFirst({
      where: { id: d.sessionId, eventId: event.id },
    });
    if (!session) return NextResponse.json({ error: "Session introuvable." }, { status: 404 });

    if (d.action === "publish_session") {
      if (event.status !== "PUBLISHED" || !event.publishedAt) {
        return NextResponse.json(
          { error: "La manifestation doit être officiellement publiée avant ses sessions." },
          { status: 409 }
        );
      }
      if (session.publishedAt) {
        const notificationsCreated = await notifyPublishedSessionMatches(session.id);
        return NextResponse.json({ session, alreadyPublished: true, notificationsCreated });
      }

      const publishedSession = await prisma.session.update({
        where: { id: session.id },
        data: { publishedAt: new Date() },
      });
      await recordAudit({
        actorId: auth.user.id,
        action: "PROGRAMME_SESSION_PUBLISHED",
        entityType: "Event",
        entityId: event.id,
        after: { sessionId: session.id, title: session.title },
        reason: "Publication officielle de la session",
      });
      await notifyPublishedSessionMatches(session.id);
      revalidatePath(`/events/${event.slug}`);
      return NextResponse.json({ session: publishedSession });
    }

    if (d.action === "mark_completed") {
      const updated = await prisma.session.update({
        where: { id: session.id },
        data: { isCompleted: d.isCompleted ?? true },
      });
      await recordAudit({
        actorId: auth.user.id,
        action: "SESSION_COMPLETION_UPDATED",
        entityType: "Session",
        entityId: session.id,
        before: { isCompleted: session.isCompleted },
        after: { isCompleted: updated.isCompleted },
        reason: d.reason || "Mise à jour de tenue de session",
      });
      return NextResponse.json({ session: updated });
    }

    if (d.action === "remove_presentation" && d.presentationId) {
      await prisma.sessionPresentation.deleteMany({
        where: { id: d.presentationId, sessionId: session.id },
      });
      await recordAudit({
        actorId: auth.user.id,
        action: "PROGRAMME_PRESENTATION_REMOVED",
        entityType: "Event",
        entityId: event.id,
        before: { sessionId: session.id, presentationId: d.presentationId },
        reason: d.reason || "Modification du programme",
      });
      revalidatePath(`/events/${event.slug}`);
      return NextResponse.json({ ok: true });
    }

    if (d.action === "assign_presentation") {
      let authorEmails: string[] = [];
      let submittingUserId: string | null = null;
      let invitedSpeakerEmail: string | null = null;

      if (d.submissionId) {
        const sub = await prisma.submission.findFirst({
          where: { id: d.submissionId, eventId: event.id },
          include: { submittingUser: { select: { id: true, email: true } } },
        });
        if (!sub) return NextResponse.json({ error: "Soumission introuvable." }, { status: 404 });
        if (!["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"].includes(sub.status)) {
          return NextResponse.json(
            { error: "Seules les communications acceptées peuvent être programmées." },
            { status: 400 }
          );
        }
        submittingUserId = sub.submittingUserId;
        const authors = Array.isArray(sub.authorsJson)
          ? (sub.authorsJson as Array<{ email?: string }>)
          : [];
        authorEmails = [sub.submittingUser.email, ...authors.map((a) => a.email || "")].filter(Boolean);
      } else if (d.invitedSpeakerId) {
        const inv = await prisma.invitedSpeaker.findFirst({
          where: { id: d.invitedSpeakerId, eventId: event.id },
        });
        if (!inv) return NextResponse.json({ error: "Invité introuvable." }, { status: 404 });
        invitedSpeakerEmail = inv.email;
      } else {
        return NextResponse.json({ error: "submissionId ou invitedSpeakerId requis." }, { status: 400 });
      }

      const speakerConflict = await checkSpeakerSimultaneousConflict({
        eventId: event.id,
        sessionId: session.id,
        startTime: session.startTime,
        endTime: session.endTime,
        authorEmails,
        submittingUserId,
        invitedSpeakerEmail,
      });

      if (speakerConflict) {
        return NextResponse.json(
          {
            error: `Conflit d'orateur : ${speakerConflict.speaker} présente déjà dans la session simultanée "${speakerConflict.sessionTitle}".`,
          },
          { status: 409 }
        );
      }

      const count = await prisma.sessionPresentation.count({ where: { sessionId: session.id } });
      const presentation = await prisma.sessionPresentation.create({
        data: {
          sessionId: session.id,
          submissionId: d.submissionId || null,
          invitedSpeakerId: d.invitedSpeakerId || null,
          speakerMode: d.speakerMode,
          sortOrder: count + 1,
        },
      });

      await recordAudit({
        actorId: auth.user.id,
        action: "PROGRAMME_UPDATED",
        entityType: "Event",
        entityId: event.id,
        after: { sessionId: session.id, submissionId: d.submissionId, invitedSpeakerId: d.invitedSpeakerId },
        reason: d.reason || "Ajout au programme scientifique (RG-13)",
      });

      revalidatePath(`/events/${event.slug}`);
      return NextResponse.json({ presentation }, { status: 201 });
    }
  }

  // Create new session
  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Données de session invalides." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  const startTime = new Date(d.startTime);
  const endTime = new Date(d.endTime);
  if (endTime <= startTime) {
    return NextResponse.json(
      { error: "L'heure de fin doit être postérieure à l'heure de début." },
      { status: 400 }
    );
  }

  if ((event.format === "HYBRID" || event.format === "ONLINE") && !d.visioUrl?.trim()) {
    return NextResponse.json(
      { error: "Un lien visioconférence est obligatoire pour une manifestation hybride ou en ligne." },
      { status: 400 }
    );
  }

  // Room conflict check
  const roomConflict = await checkSessionRoomConflict({
    eventId: event.id,
    roomCode: d.roomCode,
    startTime,
    endTime,
  });
  if (roomConflict) {
    return NextResponse.json(
      {
        error: `Conflit de salle : ${roomConflict.roomCode} est déjà occupée par la session "${roomConflict.title}" sur ce créneau.`,
      },
      { status: 409 }
    );
  }

  const session = await prisma.session.create({
    data: {
      eventId: event.id,
      themeId: d.themeId || null,
      title: d.title.trim(),
      type: d.type,
      startTime,
      endTime,
      roomCode: d.roomCode?.trim() || null,
      visioUrl: d.visioUrl?.trim() || null,
      chairName: d.chairName?.trim() || null,
      chairUserId: d.chairUserId || null,
    },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: "PROGRAMME_SESSION_CREATED",
    entityType: "Event",
    entityId: event.id,
    after: { sessionId: session.id, title: session.title, roomCode: session.roomCode },
    reason: "Création de session au programme (RG-13)",
  });

  revalidatePath(`/events/${event.slug}`);
  return NextResponse.json({ session }, { status: 201 });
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
  if (!canManageProgramme(auth.user, event)) return forbiddenResponse();

  const sessionId = req.nextUrl.searchParams.get("sessionId");
  if (!sessionId) return NextResponse.json({ error: "sessionId requis." }, { status: 400 });

  await prisma.session.deleteMany({ where: { id: sessionId, eventId: event.id } });
  await recordAudit({
    actorId: auth.user.id,
    action: "PROGRAMME_SESSION_DELETED",
    entityType: "Event",
    entityId: event.id,
    before: { sessionId },
    reason: "Suppression d'une session du programme (RG-13)",
  });
  revalidatePath(`/events/${event.slug}`);
  return NextResponse.json({ ok: true });
}
