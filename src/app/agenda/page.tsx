import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { canReadEventsAdmin } from "@/lib/rbac";
import { AgendaClient } from "./AgendaClient";

export const dynamic = "force-dynamic";

export default async function AgendaPage() {
  const user = await getSessionUser();
  const canViewInternal = user ? canReadEventsAdmin(user.globalRole) : false;

  const [faculties, publicEvents, internalEvents, savedEvents] = await Promise.all([
    prisma.faculty.findMany({
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.event.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { startDate: "asc" },
      select: {
        id: true,
        slug: true,
        title: true,
        titleEn: true,
        type: true,
        format: true,
        status: true,
        startDate: true,
        endDate: true,
        venue: true,
        facultyId: true,
        faculty: { select: { id: true, code: true, name: true } },
        organizer: { select: { name: true, affiliation: true } },
      },
    }),
    canViewInternal
      ? prisma.event.findMany({
          where: { status: { in: ["DRAFT", "SUBMITTED", "N1_APPROVED", "N2_APPROVED", "N1_REFUSED", "N2_REFUSED", "N3_REFUSED"] } },
          orderBy: { startDate: "asc" },
          select: {
            id: true,
            slug: true,
            title: true,
            titleEn: true,
            type: true,
            format: true,
            status: true,
            currentValidationLevel: true,
            isOverlapFlagged: true,
            startDate: true,
            endDate: true,
            venue: true,
            facultyId: true,
            faculty: { select: { id: true, code: true, name: true } },
            organizer: { select: { name: true, affiliation: true } },
          },
        })
      : Promise.resolve([]),
    user
      ? prisma.savedEvent.findMany({
          where: { userId: user.id },
          select: { eventId: true },
        })
      : Promise.resolve([]),
  ]);

  return (
    <AgendaClient
      isLoggedIn={Boolean(user)}
      canViewInternal={canViewInternal}
      faculties={faculties}
      publicEvents={JSON.parse(JSON.stringify(publicEvents))}
      internalEvents={JSON.parse(JSON.stringify(internalEvents))}
      savedEventIds={savedEvents.map((savedEvent) => savedEvent.eventId)}
    />
  );
}
