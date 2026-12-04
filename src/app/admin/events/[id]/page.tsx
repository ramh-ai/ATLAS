import { redirect, notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { canManageEvent, canReadEventsAdmin, canValidateEvent } from "@/lib/rbac";
import { EventDetailClient } from "./EventDetailClient";

export const dynamic = "force-dynamic";

export default async function AdminEventDetailPage({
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
      organizer: { select: { id: true, name: true, email: true, affiliation: true, globalRole: true } },
      validations: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: { name: true, globalRole: true } } },
      },
      themes: { orderBy: { sortOrder: "asc" } },
      committee: { orderBy: [{ role: "asc" }, { invitedAt: "asc" }] },
      _count: { select: { submissions: true, registrations: true } },
    },
  });

  if (!event) notFound();

  const auditLogs = await prisma.auditLog.findMany({
    where: { entityType: "Event", entityId: event.id },
    orderBy: { createdAt: "desc" },
    take: 15,
    include: { actor: { select: { name: true, globalRole: true } } },
  });

  const committeeMemberships = await prisma.committeeMember.findMany({
    where: { userId: user.id },
    include: { event: { select: { id: true, slug: true, title: true } } },
  });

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
      title={event.title}
      subtitle={`Gestion & Workflow W1 — Organisateur : ${event.organizer.name}`}
    >
      <EventDetailClient
        event={JSON.parse(JSON.stringify(event))}
        auditLogs={JSON.parse(JSON.stringify(auditLogs))}
        canManage={canManageEvent(user, event)}
        canValidateN2={canValidateEvent(user.globalRole, "N2") && event.status === "SUBMITTED"}
        canValidateN3={canValidateEvent(user.globalRole, "N3") && event.status === "N2_APPROVED"}
      />
    </AppShell>
  );
}
