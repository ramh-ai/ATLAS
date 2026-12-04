import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { StatusBadge } from "@/components/StatusBadge";
import { getSessionUser } from "@/lib/auth";
import { CalendarDays, MapPin, ShieldCheck, ArrowRight, FileCheck2, QrCode } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  const publishedEvents = await prisma.event.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { startDate: "asc" },
    include: {
      organizer: { select: { name: true, affiliation: true } },
      _count: { select: { themes: true, submissions: true, registrations: true } },
    },
  });

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <div className="h-1.5 w-full flex">
        <div className="flex-1 bg-[#00843D]" />
        <div className="flex-1 bg-white" />
        <div className="flex-1 bg-[#C8252C]" />
      </div>
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#C8252C] text-white font-bold flex items-center justify-center text-sm shadow-sm">
              R6
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">PUI – R6 Manifestations scientifiques</p>
              <p className="text-xs text-slate-600 hidden sm:block">
                Plateforme universitaire du cycle complet des événements scientifiques
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/verify"
              className="px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold text-[#C8252C] border border-[#C8252C]/30 hover:bg-[#FDF2F2]"
            >
              Vérifier un QR
            </Link>
            <Link
              href={user ? "/dashboard" : "/login"}
              className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-[#00843D] text-white hover:bg-[#00662F]"
            >
              {user ? "Mon espace" : "Connexion"}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="bg-gradient-to-br from-[#00662F] via-[#00843D] to-[#C8252C] text-white py-14 sm:py-20 px-4">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-white text-[#C8252C] shadow-sm">
                Projet Universitaire Intégré • Module R6
              </span>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                Gouvernance, évaluation en double-aveugle et gestion complète des colloques.
              </h1>
              <p className="text-base sm:text-lg text-white/90 max-w-2xl leading-relaxed">
                De la proposition académique (validation Doyen N2 &amp; Rectorat N3) jusqu’à la
                remise d’attestations certifiées par QR code, chaque étape est tracée et sécurisée.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href={user ? "/dashboard" : "/login"}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold bg-white text-[#00843D] hover:bg-slate-100 transition-colors shadow-sm"
                >
                  {user ? "Accéder au tableau de bord" : "Accéder avec un compte démo"}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/events/ciisd-2026"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold bg-[#C8252C] hover:bg-[#A31B21] text-white border border-white/30 transition-colors"
                >
                  Voir la conférence CIISD 2026
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 grid sm:grid-cols-2 lg:grid-cols-1 gap-3">
              <div className="p-4 rounded-xl bg-white text-slate-900 shadow-sm border-l-4 border-[#00843D]">
                <div className="flex items-center gap-2 text-[#00843D] font-bold text-sm">
                  <ShieldCheck className="w-4 h-4" />
                  W1 • Validation N2 → N3
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Avis motivé du Doyen, affectation de budget et code Rectorat avant publication.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-white text-slate-900 shadow-sm border-l-4 border-[#C8252C]">
                <div className="flex items-center gap-2 text-[#C8252C] font-bold text-sm">
                  <FileCheck2 className="w-4 h-4" />
                  W2 • Double-Aveugle Serveur
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Affectation automatique sans conflit d’affiliation, masquage strict des métadonnées et PDF.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-white text-slate-900 shadow-sm border-l-4 border-[#00843D] sm:col-span-2 lg:col-span-1">
                <div className="flex items-center gap-2 text-[#00843D] font-bold text-sm">
                  <QrCode className="w-4 h-4" />
                  W3 • Paiement, Badges &amp; Attestations QR
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Passerelle SATIM/CIB/Dahabia idempotente, scan ATS sur place et vérification publique.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Published Events */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Manifestations publiées</h2>
              <p className="text-sm text-slate-600">
                Pages publiques générées automatiquement après validation finale N3 (Rectorat).
              </p>
            </div>
            <Link href="/api/docs" className="text-sm font-semibold text-[#C8252C] hover:underline">
              Documentation OpenAPI / Swagger →
            </Link>
          </div>

          {publishedEvents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-600">
              Aucune manifestation publiée pour le moment.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {publishedEvents.map((ev) => (
                <article
                  key={ev.id}
                  className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <StatusBadge status={ev.type} />
                      {ev.callOpen && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EBF7F0] text-[#00662F] border border-[#00843D]/30">
                          Appel à communications ouvert
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 leading-snug">{ev.title}</h3>
                    <p className="text-sm text-slate-600 mt-2 line-clamp-3">{ev.objectives}</p>
                    <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <CalendarDays className="w-4 h-4 text-[#00843D] shrink-0" />
                        <span>
                          {new Date(ev.startDate).toLocaleDateString("fr-FR")} –{" "}
                          {new Date(ev.endDate).toLocaleDateString("fr-FR")}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-[#C8252C] shrink-0" />
                        <span>{ev.venue}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      {ev._count.themes} thèmes • {ev._count.submissions} soumissions
                    </span>
                    <Link
                      href={`/events/${ev.slug}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-[#00843D] hover:underline"
                    >
                      Ouvrir la page
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 py-6 px-4 text-center text-xs text-slate-600">
        PUI – R6 Manifestations scientifiques • Plateforme universitaire • Double-aveugle &amp; RBAC serveur
      </footer>
    </div>
  );
}
