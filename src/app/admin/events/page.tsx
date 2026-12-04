import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { canCreateEvent, canReadEventsAdmin } from "@/lib/rbac";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  CalendarPlus,
  CheckSquare,
  ExternalLink,
  EyeOff,
  MapPin,
} from "lucide-react";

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

  const pendingEventCount = events.filter(
    (event) => event.status === "SUBMITTED" || event.status === "N2_APPROVED"
  ).length;
  const publishedEventCount = events.filter((event) => event.status === "PUBLISHED").length;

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
      <div className="mx-auto max-w-5xl space-y-10">
        <section className="border-b border-[#BEC9BF] pb-8">
          <div className="flex flex-col items-start gap-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#BEC9BF] bg-[#F1F5EF] px-3 py-1 text-xs font-medium text-[#3F4942]">
              <span className="h-2 w-2 rounded-full bg-[#005030]" />
              Université Badji Mokhtar – Annaba · PUI – R6
            </span>
            <h2 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-[#181D19] sm:text-4xl">
              Les manifestations scientifiques, en toute simplicité.
            </h2>
            <p className="max-w-2xl text-base leading-7 text-[#3F4942]">
              Suivez les propositions, les validations institutionnelles et les comités
              scientifiques depuis un espace unique.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {canCreateEvent(user.globalRole) && (
                <Link
                  href="/admin/events/new"
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#005030] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#003921] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005030]"
                >
                  <CalendarPlus className="h-4 w-4" />
                  Nouvelle proposition
                </Link>
              )}
              <Link
                href="/api/docs"
                className="inline-flex items-center justify-center gap-2 rounded-md border border-[#BEC9BF] bg-white px-4 py-2.5 text-sm font-semibold text-[#181D19] transition-colors hover:bg-[#F1F5EF]"
              >
                Documentation API
                <ExternalLink className="h-4 w-4 text-[#005030]" />
              </Link>
            </div>
          </div>
        </section>

        <section aria-label="Étapes de gestion" className="grid gap-4 md:grid-cols-3">
          <article className="flex h-full flex-col gap-3 rounded-xl border border-[#BEC9BF] bg-[#F1F5EF] p-5">
            <div className="flex items-center gap-3">
              <CheckSquare className="h-5 w-5 text-[#005030]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#181D19]">Proposition & validation</h3>
            </div>
            <p className="text-sm leading-6 text-[#3F4942]">
              {pendingEventCount} proposition(s) en attente des validations N2 ou N3.
            </p>
          </article>
          <article className="flex h-full flex-col gap-3 rounded-xl border border-[#BEC9BF] bg-[#F1F5EF] p-5">
            <div className="flex items-center gap-3">
              <EyeOff className="h-5 w-5 text-[#005030]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#181D19]">Évaluation double-aveugle</h3>
            </div>
            <p className="text-sm leading-6 text-[#3F4942]">
              Suivez les comités scientifiques et les soumissions de chaque manifestation.
            </p>
          </article>
          <article className="flex h-full flex-col gap-3 rounded-xl border border-[#BEC9BF] bg-[#F1F5EF] p-5">
            <div className="flex items-center gap-3">
              <BadgeCheck className="h-5 w-5 text-[#005030]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#181D19]">Badges & attestations</h3>
            </div>
            <p className="text-sm leading-6 text-[#3F4942]">
              {publishedEventCount} manifestation(s) publiée(s), accessibles au public.
            </p>
          </article>
        </section>

        <section id="events" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-[#181D19]">
                Manifestations enregistrées
              </h2>
              <p className="mt-1 text-sm text-[#3F4942]">
                {events.length} manifestation(s) dans le système · Organisez et suivez leur avancement.
              </p>
            </div>
          </div>

          {events.length === 0 ? (
            <div className="rounded-xl border border-[#BEC9BF] bg-white p-10 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-[#6F7A71]" aria-hidden="true" />
              <p className="mt-3 text-sm text-[#3F4942]">
                Aucune manifestation pour le moment.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {events.map((ev) => (
                <article
                  key={ev.id}
                  className="flex flex-col justify-between gap-5 rounded-xl border border-[#BEC9BF] bg-white p-5 transition-colors hover:bg-[#FAFDF7] md:flex-row md:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ev.status} />
                      <StatusBadge status={ev.type} />
                      {ev.budgetCode && (
                        <span className="rounded-full border border-[#BEC9BF] bg-[#F1F5EF] px-2.5 py-0.5 font-mono text-xs text-[#3F4942]">
                          Code : {ev.budgetCode}
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-semibold leading-snug text-[#181D19]">
                      {ev.title}
                    </h3>
                    <p className="text-sm text-[#3F4942]">
                      Organisateur : <strong className="font-semibold">{ev.organizer.name}</strong>{" "}
                      ({ev.organizer.globalRole})
                    </p>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#3F4942]">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5 text-[#005030]" aria-hidden="true" />
                        {new Date(ev.startDate).toLocaleDateString("fr-FR")} –{" "}
                        {new Date(ev.endDate).toLocaleDateString("fr-FR")}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#752D32]" aria-hidden="true" />
                        {ev.venue}
                      </span>
                    </div>
                    <p className="text-xs text-[#6F7A71]">
                      {ev._count.themes} thèmes · {ev._count.committee} membres du comité ·{" "}
                      {ev._count.submissions} soumissions · {ev._count.registrations} inscrits
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {ev.status === "PUBLISHED" && (
                      <Link
                        href={`/events/${ev.slug}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#BEC9BF] px-3 py-2.5 text-xs font-semibold text-[#181D19] transition-colors hover:bg-[#F1F5EF]"
                      >
                        Page publique
                        <ExternalLink className="h-3.5 w-3.5 text-[#005030]" />
                      </Link>
                    )}
                    <Link
                      href={`/admin/events/${ev.id}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#005030] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#003921] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005030]"
                    >
                      Gérer / Valider
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
