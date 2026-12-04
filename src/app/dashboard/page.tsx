import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { ROLE_LABELS_FR, canCreateEvent, canReadEventsAdmin } from "@/lib/rbac";
import { CalendarDays, ClipboardList, FileText, Users, ArrowRight, ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const committeeMemberships = await prisma.committeeMember.findMany({
    where: { userId: user.id },
    include: { event: { select: { id: true, slug: true, title: true } } },
  });

  const [eventsCount, pendingN2Count, pendingN3Count, mySubmissionsCount, myAssignmentsCount, registrationsCount, recentEvents] =
    await Promise.all([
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
    <AppShell
      user={shellUser}
      title="Tableau de bord"
      subtitle={`Bienvenue, ${user.name} — ${ROLE_LABELS_FR[user.globalRole]}`}
    >
      <div className="space-y-6">
        {/* Role action banner */}
        {user.globalRole === "N2" && pendingN2Count > 0 && (
          <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-[#C8252C] shrink-0" />
              <p className="text-sm font-medium text-[#A31B21]">
                Vous avez <strong>{pendingN2Count}</strong> dossier(s) en attente de validation N2 (Doyen).
              </p>
            </div>
            <Link
              href="/admin/events"
              className="px-4 py-2 rounded-lg bg-[#C8252C] text-white text-xs font-semibold hover:bg-[#A31B21]"
            >
              Traiter les dossiers
            </Link>
          </div>
        )}

        {user.globalRole === "N3" && pendingN3Count > 0 && (
          <div className="p-4 rounded-xl bg-[#EBF7F0] border border-[#00843D]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-[#00843D] shrink-0" />
              <p className="text-sm font-medium text-[#00662F]">
                Vous avez <strong>{pendingN3Count}</strong> dossier(s) validé(s) N2 en attente de validation finale N3 (Rectorat).
              </p>
            </div>
            <Link
              href="/admin/events"
              className="px-4 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
            >
              Valider &amp; budgéter
            </Link>
          </div>
        )}

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
              <span>Manifestations</span>
              <CalendarDays className="w-4 h-4 text-[#00843D]" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">{eventsCount}</p>
            <p className="text-xs text-slate-500 mt-1">
              N2 attente: {pendingN2Count} • N3 attente: {pendingN3Count}
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
              <span>Mes soumissions</span>
              <FileText className="w-4 h-4 text-[#C8252C]" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">{mySubmissionsCount}</p>
            <p className="text-xs text-slate-500 mt-1">Communications déposées</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
              <span>Évaluations à faire</span>
              <ClipboardList className="w-4 h-4 text-[#C8252C]" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">{myAssignmentsCount}</p>
            <p className="text-xs text-slate-500 mt-1">Grilles double-aveugle en attente</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
              <span>Inscriptions</span>
              <Users className="w-4 h-4 text-[#00843D]" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">{registrationsCount}</p>
            <p className="text-xs text-slate-500 mt-1">Toutes manifestations confondues</p>
          </div>
        </div>

        {/* RBAC Matrix Reminder & Quick Actions */}
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">Manifestations récentes</h2>
              {canCreateEvent(user.globalRole) && (
                <Link
                  href="/admin/events/new"
                  className="px-3 py-1.5 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
                >
                  + Nouvelle proposition
                </Link>
              )}
            </div>
            <div className="divide-y divide-slate-100">
              {recentEvents.map((ev) => (
                <div key={ev.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ev.status} />
                      <StatusBadge status={ev.type} />
                    </div>
                    <p className="font-semibold text-slate-900 mt-1.5">{ev.title}</p>
                    <p className="text-xs text-slate-600">
                      Organisateur : {ev.organizer.name} • {ev._count.submissions} soumissions •{" "}
                      {ev._count.registrations} inscrits
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {ev.status === "PUBLISHED" && (
                      <Link
                        href={`/events/${ev.slug}`}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Page publique
                      </Link>
                    )}
                    {canReadEventsAdmin(user.globalRole) && (
                      <Link
                        href={`/admin/events/${ev.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
                      >
                        Ouvrir
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h2 className="font-bold text-slate-900">Droits RBAC actifs</h2>
            <div className="text-xs space-y-2 text-slate-700">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="font-semibold text-slate-900">Rôle global : {user.globalRole}</p>
                <p className="text-slate-600 mt-0.5">{ROLE_LABELS_FR[user.globalRole]}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="font-semibold text-slate-900">Gestion manifestations</p>
                <p className="text-slate-600 mt-0.5">
                  {canCreateEvent(user.globalRole)
                    ? "Accès complet (création / gestion)"
                    : canReadEventsAdmin(user.globalRole)
                      ? "Lecture seule"
                      : "Aucun accès back-office"}
                </p>
              </div>
              {committeeMemberships.length > 0 && (
                <div className="p-2.5 rounded-lg bg-[#FDF2F2] border border-[#C8252C]/30">
                  <p className="font-semibold text-[#A31B21]">Rôles par événement (Comité)</p>
                  <ul className="mt-1 space-y-1 text-[#C8252C]">
                    {committeeMemberships.map((m) => (
                      <li key={m.id}>
                        • {m.event.title} : <strong>{m.role}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
