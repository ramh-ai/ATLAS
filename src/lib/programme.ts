import { prisma } from "./prisma";

export interface SessionSlotLike {
  id?: string;
  startTime: Date;
  endTime: Date;
  roomCode?: string | null;
}

export function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && aEnd > bStart;
}

/**
 * Checks if a room is already occupied by another session at an overlapping time.
 */
export async function checkSessionRoomConflict(params: {
  eventId: string;
  sessionId?: string;
  roomCode?: string | null;
  startTime: Date;
  endTime: Date;
}) {
  if (!params.roomCode || !params.roomCode.trim()) return null;

  const conflict = await prisma.session.findFirst({
    where: {
      id: params.sessionId ? { not: params.sessionId } : undefined,
      roomCode: params.roomCode.trim(),
      startTime: { lt: params.endTime },
      endTime: { gt: params.startTime },
    },
    select: { id: true, title: true, roomCode: true, startTime: true, endTime: true },
  });

  return conflict;
}

/**
 * Checks if any author of a submission (or an invited speaker) is already presenting
 * in another overlapping session.
 */
export async function checkSpeakerSimultaneousConflict(params: {
  eventId: string;
  sessionId: string;
  startTime: Date;
  endTime: Date;
  authorEmails: string[];
  submittingUserId?: string | null;
  invitedSpeakerEmail?: string | null;
}) {
  const targetEmails = new Set(
    [...params.authorEmails, params.invitedSpeakerEmail || ""]
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );

  const overlappingSessions = await prisma.session.findMany({
    where: {
      eventId: params.eventId,
      id: { not: params.sessionId },
      startTime: { lt: params.endTime },
      endTime: { gt: params.startTime },
    },
    include: {
      presentations: {
        include: {
          invitedSpeaker: { select: { email: true, name: true } },
          submission: { select: { number: true, submittingUserId: true, authorsJson: true } },
        },
      },
    },
  });

  for (const sess of overlappingSessions) {
    for (const p of sess.presentations) {
      if (p.invitedSpeaker) {
        if (targetEmails.has(p.invitedSpeaker.email.trim().toLowerCase())) {
          return { sessionTitle: sess.title, speaker: p.invitedSpeaker.name };
        }
      }
      if (p.submission) {
        if (params.submittingUserId && p.submission.submittingUserId === params.submittingUserId) {
          return { sessionTitle: sess.title, speaker: `Auteur de ${p.submission.number}` };
        }
        const authors = Array.isArray(p.submission.authorsJson)
          ? (p.submission.authorsJson as Array<{ email?: string; name: string }>)
          : [];
        for (const a of authors) {
          if (a.email && targetEmails.has(a.email.trim().toLowerCase())) {
            return { sessionTitle: sess.title, speaker: a.name };
          }
        }
      }
    }
  }

  return null;
}

/**
 * RG-08: Checks whether an accepted submission has at least one paid author registration.
 */
export async function hasPaidAuthorRegistration(params: {
  eventId: string;
  submittingUserId: string;
  submittingUserEmail?: string | null;
  authorsJson: unknown;
}): Promise<boolean> {
  const authors = Array.isArray(params.authorsJson)
    ? (params.authorsJson as Array<{ email?: string }>)
    : [];
  const emails = [
    params.submittingUserEmail || "",
    ...authors.map((a) => a.email || ""),
  ]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const paidCount = await prisma.registration.count({
    where: {
      eventId: params.eventId,
      paymentStatus: "PAID",
      OR: [
        { userId: params.submittingUserId },
        ...(emails.length > 0 ? [{ email: { in: emails } }] : []),
      ],
    },
  });

  return paidCount > 0;
}
