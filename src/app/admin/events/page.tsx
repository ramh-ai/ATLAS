import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { canCreateEvent, canReadEventsAdmin } from "@/lib/rbac";
import { CalendarPlus, ArrowRight, ExternalLink } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canReadEventsAdmin(user.globalRole)) redirect("/dashboard");

  const committeeMemberships = await prisma.committeeMember.findMany({
    where: { userId: user.id },
    include: { event: { select: { id: true, slug: true, title: true } } },
  });

  const events = await prisma.event.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      organizer: { select: { name: true, affiliation: true, globalRole: true } },
      _count: { select: { themes: true, committee: true, submissions: true, registrations: true } },
    },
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
      title="Manifestations scientifiques"
      subtitle="Propositions, validations N2/N3 et suivi des comités"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            {events.length} manifestation(s) enregistrée(s) dans le système.
          </p>
          {canCreateEvent(user.globalRole) && (
            <Link
              href="/admin/events/new"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white text-sm font-semibold"
            >
              <CalendarPlus className="w-4 h-4" />
              Nouvelle proposition (EV01)
            </Link>
          )}
        </div>

        {events.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-600">
            Aucune manifestation pour le moment.
          </div>
        ) : (
          <div className="space-y-3">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={ev.status} />
                    <StatusBadge status={ev.type} />
                    {ev.budgetCode && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-xs font-mono text-slate-700">
                        Code : {ev.budgetCode}
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-slate-900">{ev.title}</h2>
                  <p className="text-xs text-slate-600">
                    Organisateur : <strong>{ev.organizer.name}</strong> ({ev.organizer.globalRole}) •{" "}
                    {new Date(ev.startDate).toLocaleDateString("fr-FR")} →{" "}
                    {new Date(ev.endDate).toLocaleDateString("fr-FR")} • {ev.venue}
                  </p>
                  <p className="text-xs text-slate-500">
                    {ev._count.themes} thèmes • {ev._count.committee} membres comité •{" "}
                    {ev._count.submissions} soumissions • {ev._count.registrations} inscrits
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {ev.status === "PUBLISHED" && (
                    <Link
                      href={`/events/${ev.slug}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Page publique
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  )}
                  <Link
                    href={`/admin/events/${ev.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
                  >
                    Gérer / Valider
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
