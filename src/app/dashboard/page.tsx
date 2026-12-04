import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ROLE_LABELS_FR, canCreateEvent, canReadEventsAdmin } from "@/lib/rbac";
import { DashboardClient } from "./DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const committeeMemberships = await prisma.committeeMember.findMany({
    where: { userId: user.id },
    include: { event: { select: { id: true, slug: true, title: true } } },
  });

  const [
    eventsCount,
    pendingN2Count,
    pendingN3Count,
    mySubmissionsCount,
    myAssignmentsCount,
    registrationsCount,
    recentEvents,
  ] = await Promise.all([
    prisma.event.count(),
    prisma.event.count({ where: { status: "SUBMITTED" } }),
    prisma.event.count({ where: { status: "N2_APPROVED" } }),
    prisma.submission.count({ where: { submittingUserId: user.id } }),
    prisma.reviewAssignment.count({
      where: { reviewerMember: { userId: user.id }, completedAt: null },
    }),
    prisma.registration.count(),
    prisma.event.findMany({
      take: 6,
      orderBy: { updatedAt: "desc" },
      include: {
        organizer: { select: { name: true } },
        _count: { select: { submissions: true, registrations: true } },
      },
    }),
  ]);

  const shellUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    affiliation: user.affiliation,
    globalRole: user.globalRole,
    committeeMemberships: committeeMemberships.map((m) => ({
      id: m.id,
      eventId: m.eventId,
      role: m.role,
      event: m.event,
    })),
  };

  return (
    <DashboardClient
      user={shellUser}
      roleLabel={ROLE_LABELS_FR[user.globalRole]}
      canCreate={canCreateEvent(user.globalRole)}
      canReadAdmin={canReadEventsAdmin(user.globalRole)}
      eventsCount={eventsCount}
      pendingN2Count={pendingN2Count}
      pendingN3Count={pendingN3Count}
      mySubmissionsCount={mySubmissionsCount}
      myAssignmentsCount={myAssignmentsCount}
      registrationsCount={registrationsCount}
      recentEvents={JSON.parse(JSON.stringify(recentEvents))}
    />
  );
}
