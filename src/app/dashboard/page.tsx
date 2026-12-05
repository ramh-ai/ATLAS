import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ROLE_LABELS_FR, canCreateEvent, canReadEventsAdmin, canViewDashboard } from "@/lib/rbac";
import {
  getFacultyDashboard,
  getOrganizerEventMetrics,
  getRectorateDashboard,
} from "@/lib/dashboards";
import { getSystemSettings } from "@/lib/settings";
import { DashboardClient } from "./DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [committeeMemberships, isVolunteer] = await Promise.all([
    prisma.committeeMember.findMany({
      where: { userId: user.id },
      include: { event: { select: { id: true, slug: true, title: true } } },
    }),
    prisma.organizingCommitteeMember.findFirst({
      where: { userId: user.id, role: "VOLUNTEER" },
    }),
  ]);

  const [
    eventsCount,
    pendingN1Count,
    pendingN2Count,
    pendingN3Count,
    mySubmissionsCount,
    myAssignmentsCount,
    registrationsCount,
    recentEvents,
    faculties,
    settings,
    savedEvents,
  ] = await Promise.all([
    prisma.event.count(),
    prisma.event.count({ where: { currentValidationLevel: "N1_N4" } }),
    prisma.event.count({ where: { currentValidationLevel: "N2" } }),
    prisma.event.count({ where: { currentValidationLevel: "N3" } }),
    prisma.submission.count({ where: { submittingUserId: user.id } }),
    prisma.reviewAssignment.count({
      where: { isActive: true, reviewerMember: { userId: user.id }, completedAt: null },
    }),
    prisma.registration.count(),
    prisma.event.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        organizer: { select: { name: true } },
        _count: { select: { submissions: true, registrations: true } },
      },
    }),
    prisma.faculty.findMany({
      orderBy: [{ createdAt: "asc" }, { code: "asc" }],
      select: { id: true, code: true, name: true, nameEn: true, nameAr: true },
    }),
    getSystemSettings(),
    prisma.savedEvent.findMany({
      where: { userId: user.id },
      select: { eventId: true },
    }),
  ]);

  const showDashboards = canViewDashboard(user.globalRole);
  const organizerMetrics = showDashboards ? await getOrganizerEventMetrics(user) : [];
  const facultyDashboard =
    user.globalRole === "N2" && user.facultyId
      ? await getFacultyDashboard(user.facultyId)
      : null;
  const rectorateDashboard =
    user.globalRole === "N3" ? await getRectorateDashboard() : null;

  const shellUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    affiliation: user.affiliation,
    globalRole: user.globalRole,
    isVolunteer: Boolean(isVolunteer),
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
      pendingN1Count={pendingN1Count}
      pendingN2Count={pendingN2Count}
      pendingN3Count={pendingN3Count}
      mySubmissionsCount={mySubmissionsCount}
      myAssignmentsCount={myAssignmentsCount}
      registrationsCount={registrationsCount}
      recentEvents={JSON.parse(JSON.stringify(recentEvents))}
      savedEventIds={savedEvents.map((savedEvent) => savedEvent.eventId)}
      faculties={JSON.parse(JSON.stringify(faculties))}
      organizerMetrics={JSON.parse(JSON.stringify(organizerMetrics))}
      facultyDashboard={JSON.parse(JSON.stringify(facultyDashboard))}
      rectorateDashboard={JSON.parse(JSON.stringify(rectorateDashboard))}
      systemSettings={JSON.parse(JSON.stringify(settings))}
    />
  );
}
