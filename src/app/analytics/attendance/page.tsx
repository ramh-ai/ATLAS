import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canViewDashboard } from "@/lib/rbac";
import { getAnalyticsData } from "@/lib/analytics";
import { AnalyticsDashboard } from "@/components/AnalyticsDashboard";

export const dynamic = "force-dynamic";

export default async function AttendanceAnalyticsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canViewDashboard(user.globalRole) && user.globalRole !== "A2") redirect("/dashboard");

  const [committeeMemberships, isVolunteer, data] = await Promise.all([
    prisma.committeeMember.findMany({
      where: { userId: user.id },
      include: { event: { select: { id: true, slug: true, title: true } } },
    }),
    prisma.organizingCommitteeMember.findFirst({
      where: { userId: user.id, role: "VOLUNTEER" },
    }),
    getAnalyticsData(user, {}),
  ]);

  const shellUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    affiliation: user.affiliation,
    globalRole: user.globalRole,
    isVolunteer: Boolean(isVolunteer),
    committeeMemberships: committeeMemberships.map((member) => ({
      id: member.id,
      eventId: member.eventId,
      role: member.role,
      event: member.event,
    })),
  };

  return <AnalyticsDashboard user={shellUser} mode="attendance" initialData={JSON.parse(JSON.stringify(data))} />;
}
