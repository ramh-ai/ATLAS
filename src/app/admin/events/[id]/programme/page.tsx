import { redirect, notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { canManageProgramme, canReadEventsAdmin } from "@/lib/rbac";
import { hasPaidAuthorRegistration } from "@/lib/programme";
import { ProgrammeClient } from "./ProgrammeClient";

export const dynamic = "force-dynamic";

export default async function EventProgrammePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canReadEventsAdmin(user.globalRole)) redirect("/dashboard");

  const { id } = await params;
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      themes: { orderBy: { sortOrder: "asc" } },
      invitedSpeakers: { orderBy: { createdAt: "asc" } },
      sessions: {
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
                },
              },
            },
          },
        },
      },
      submissions: {
        where: { status: { in: ["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER", "WITHDRAWN_UNPAID"] } },
        orderBy: { number: "asc" },
        include: {
          theme: { select: { title: true } },
          submittingUser: { select: { id: true, email: true, name: true } },
        },
      },
    },
  });

  if (!event) notFound();

  const rooms = await prisma.room.findMany({ orderBy: { name: "asc" } });

  const submissionsWithPaidFlag = await Promise.all(
    event.submissions.map(async (s) => {
      const hasPaidAuthor = await hasPaidAuthorRegistration({
        eventId: event.id,
        submittingUserId: s.submittingUserId,
        submittingUserEmail: s.submittingUser.email,
        authorsJson: s.authorsJson,
      });
      return {
        id: s.id,
        number: s.number,
        title: s.title,
        status: s.status,
        presentationType: s.presentationType,
        theme: s.theme,
        hasPaidAuthor,
      };
    })
  );

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
      }}
      title={`Programme — ${event.title}`}
      subtitle="Sessions thématiques, conférenciers invités, conflits salle/orateur et règle RG-08"
    >
      <ProgrammeClient
        event={{
          id: event.id,
          slug: event.slug,
          title: event.title,
          format: event.format,
          isPublished: event.status === "PUBLISHED" && Boolean(event.publishedAt),
          startDate: event.startDate.toISOString(),
          paymentDeadlineDays: event.paymentDeadlineDays,
        }}
        canManage={canManageProgramme(user, event)}
        themes={event.themes}
        rooms={rooms}
        sessions={JSON.parse(JSON.stringify(event.sessions))}
        invitedSpeakers={JSON.parse(JSON.stringify(event.invitedSpeakers))}
        acceptedSubmissions={submissionsWithPaidFlag}
      />
    </AppShell>
  );
}
