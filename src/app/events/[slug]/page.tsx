import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PublicEventView } from "./PublicEventView";

export const dynamic = "force-dynamic";

export default async function PublicEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const event = await prisma.event.findUnique({
    where: { slug },
    include: {
      faculty: { select: { code: true, name: true } },
      organizer: { select: { name: true, affiliation: true } },
      themes: { orderBy: { sortOrder: "asc" } },
      committee: {
        orderBy: [{ role: "asc" }, { name: "asc" }],
        select: { id: true, name: true, affiliation: true, isExternal: true, role: true },
      },
      organizingCommittee: {
        orderBy: [{ role: "asc" }, { name: "asc" }],
        select: { id: true, name: true, affiliation: true, role: true },
      },
      invitedSpeakers: {
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, affiliation: true, topic: true, mode: true },
      },
      sessions: {
        where: { publishedAt: { not: null } },
        orderBy: { startTime: "asc" },
        include: {
          theme: { select: { title: true, titleEn: true } },
          presentations: {
            orderBy: { sortOrder: "asc" },
            include: {
              invitedSpeaker: { select: { name: true, affiliation: true, topic: true, mode: true } },
              submission: {
                select: {
                  id: true,
                  number: true,
                  title: true,
                  status: true,
                  authorsJson: true,
                },
              },
            },
          },
        },
      },
      submissions: {
        where: { status: { in: ["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"] } },
        select: {
          id: true,
          number: true,
          title: true,
          status: true,
          authorsJson: true,
          theme: { select: { title: true, titleEn: true } },
        },
        orderBy: { number: "asc" },
      },
    },
  });

  // Published ONLY after final validation level
  if (!event || event.status !== "PUBLISHED") {
    notFound();
  }

  // RG-12: strictly strip emails from authorsJson before passing to public client
  const safeSubmissions = event.submissions.map((s) => ({
    id: s.id,
    number: s.number,
    title: s.title,
    status: s.status,
    theme: s.theme,
    authors: Array.isArray(s.authorsJson)
      ? (s.authorsJson as Array<{ name: string; affiliation: string }>).map((a) => ({
          name: a.name,
          affiliation: a.affiliation,
        }))
      : [],
  }));

  const safeSessions = event.sessions.map((sess) => ({
    id: sess.id,
    title: sess.title,
    type: sess.type,
    startTime: sess.startTime,
    endTime: sess.endTime,
    roomCode: sess.roomCode,
    visioUrl: sess.visioUrl,
    chairName: sess.chairName,
    theme: sess.theme,
    presentations: sess.presentations
      .filter(
        (p) =>
          p.invitedSpeaker ||
          (p.submission && ["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"].includes(p.submission.status))
      )
      .map((p) => ({
        id: p.id,
        speakerMode: p.speakerMode,
        invitedSpeaker: p.invitedSpeaker,
        submission: p.submission
          ? {
              id: p.submission.id,
              number: p.submission.number,
              title: p.submission.title,
              authors: Array.isArray(p.submission.authorsJson)
                ? (p.submission.authorsJson as Array<{ name: string; affiliation: string }>).map((a) => ({
                    name: a.name,
                    affiliation: a.affiliation,
                  }))
                : [],
            }
          : null,
      })),
  }));

  return (
    <PublicEventView
      event={JSON.parse(
        JSON.stringify({
          ...event,
          submissions: safeSubmissions,
          sessions: safeSessions,
        })
      )}
    />
  );
}
