import { redirect, notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { canManageEvent, canReadEventsAdmin } from "@/lib/rbac";
import { PresidentDashboardClient } from "./PresidentDashboardClient";

export const dynamic = "force-dynamic";

export default async function EventSubmissionsAdminPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const committeeMemberships = await prisma.committeeMember.findMany({
    where: { userId: user.id },
    include: { event: { select: { id: true, slug: true, title: true } } },
  });

  const isPresident = committeeMemberships.some(
    (m) => m.eventId === id && m.role === "PRESIDENT"
  );

  if (!isPresident && !canReadEventsAdmin(user.globalRole)) {
    redirect("/dashboard");
  }

  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      submissions: {
        orderBy: { createdAt: "desc" },
        include: {
          theme: { select: { title: true } },
          assignments: {
            where: { isActive: true },
            include: {
              reviewerMember: { select: { id: true, name: true, affiliation: true } },
              review: {
                select: {
                  overallScore: true,
                  recommendation: true,
                  authorComment: true,
                  confidentialComment: true,
                  submittedAt: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!event) notFound();

  const canDecide = isPresident || canManageEvent(user, event);

  return (
    <AppShell
      user={{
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
      }}
      title={`Communications — ${event.title}`}
      subtitle="Dashboard Président du comité : auto-affectation CO03, suivi, relances et décisions (CO06/CO07)"
    >
      <PresidentDashboardClient
        eventId={event.id}
        reviewersPerSubmission={event.reviewersPerSubmission}
        submissions={JSON.parse(JSON.stringify(event.submissions))}
        canDecide={canDecide}
      />
    </AppShell>
  );
}
