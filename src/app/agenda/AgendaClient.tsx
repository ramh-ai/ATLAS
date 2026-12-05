"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { InterestToggle } from "@/components/InterestToggle";
import { CalendarDays, MapPin, Filter, ArrowLeft, ExternalLink, AlertTriangle } from "lucide-react";

interface AgendaEvent {
  id: string;
  slug: string;
  title: string;
  titleEn: string | null;
  type: string;
  format: string;
  status: string;
  currentValidationLevel?: string | null;
  isOverlapFlagged?: boolean;
  startDate: string;
  endDate: string;
  venue: string;
  facultyId: string | null;
  faculty: { id: string; code: string; name: string } | null;
  organizer: { name: string; affiliation: string };
}

export function AgendaClient({
  isLoggedIn,
  canViewInternal,
  faculties,
  publicEvents,
  internalEvents,
  savedEventIds,
}: {
  isLoggedIn: boolean;
  canViewInternal: boolean;
  faculties: Array<{ id: string; code: string; name: string }>;
  publicEvents: AgendaEvent[];
  internalEvents: AgendaEvent[];
  savedEventIds: string[];
}) {
  const [tab, setTab] = useState<"public" | "internal">("public");
  const [facultyFilter, setFacultyFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const sourceList = tab === "public" ? publicEvents : internalEvents;

  const filtered = useMemo(() => {
    return sourceList.filter((ev) => {
      if (facultyFilter && ev.facultyId !== facultyFilter) return false;
      if (typeFilter && ev.type !== typeFilter) return false;
      if (fromDate && new Date(ev.endDate) < new Date(fromDate)) return false;
      if (toDate && new Date(ev.startDate) > new Date(toDate)) return false;
      return true;
    });
  }, [sourceList, facultyFilter, typeFilter, fromDate, toDate]);

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div className="h-1.5 w-full flex">
        <div className="flex-1 bg-[#00843D]" />
        <div className="flex-1 bg-white" />
        <div className="flex-1 bg-[#C8252C]" />
      </div>

      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            href={isLoggedIn ? "/dashboard" : "/"}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#00843D] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            {isLoggedIn ? "Retour au tableau de bord" : "Accueil PUI – R6"}
          </Link>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Agenda consolidé universitaire
          </span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Agenda consolidé des manifestations scientifiques
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Vue publique des manifestations publiées et vue interne des dossiers en cours de validation.
            </p>
          </div>

          {canViewInternal && (
            <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50">
              <button
                type="button"
                onClick={() => setTab("public")}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  tab === "public" ? "bg-[#00843D] text-white" : "text-slate-700"
                }`}
              >
                Vue publique ({publicEvents.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("internal")}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  tab === "internal" ? "bg-[#C8252C] text-white" : "text-slate-700"
                }`}
              >
                Vue interne / en validation ({internalEvents.length})
              </button>
            </div>
          )}
        </div>

        {/* Filtres */}
        <section
          aria-label="Filtres de l'agenda"
          className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Faculté
            </label>
            <select
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
            >
              <option value="">Toutes les facultés</option>
              {faculties.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
            >
              <option value="">Tous les types</option>
              <option value="INTERNATIONAL_CONF">Conférence internationale</option>
              <option value="INTERNATIONAL_COLLOQUIUM">Colloque international</option>
              <option value="NATIONAL_CONF">Conférence nationale</option>
              <option value="NATIONAL_COLLOQUIUM">Colloque national</option>
              <option value="THEMATIC_SCHOOL">École thématique</option>
              <option value="STUDY_DAY">Journée d&apos;étude</option>
              <option value="SEMINAR">Séminaire</option>
              <option value="WORKSHOP">Workshop / Atelier</option>
              <option value="DOCTORAL_DAY">Journée doctorale</option>
              <option value="ROUND_TABLE">Table ronde</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">À partir du</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jusqu&apos;au</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
            />
          </div>
        </section>

        {/* Résultats */}
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-slate-200 text-sm text-slate-600">
              Aucune manifestation ne correspond à ces critères.
            </div>
          ) : (
            filtered.map((ev) => (
              <article
                key={ev.id}
                className="p-5 rounded-xl border border-slate-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#00843D]/40 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={ev.status} />
                    <StatusBadge status={ev.type} />
                    <StatusBadge status={ev.format} />
                    {ev.faculty && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
                        {ev.faculty.code}
                      </span>
                    )}
                    {ev.isOverlapFlagged && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-950 text-xs font-semibold">
                        <AlertTriangle className="w-3 h-3" /> Chevauchement RG-15
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">{ev.title}</h2>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-[#00843D]" />
                      {new Date(ev.startDate).toLocaleDateString("fr-FR")} –{" "}
                      {new Date(ev.endDate).toLocaleDateString("fr-FR")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#C8252C]" />
                      {ev.venue}
                    </span>
                    <span>Organisateur : {ev.organizer.name}</span>
                  </div>
                </div>

                <div className="shrink-0 flex flex-wrap items-center gap-2">
                  {isLoggedIn && (
                    <InterestToggle
                      type="EVENT"
                      itemId={ev.id}
                      initiallySaved={savedEventIds.includes(ev.id)}
                    />
                  )}
                  {ev.status === "PUBLISHED" ? (
                    <Link
                      href={`/events/${ev.slug}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
                    >
                      Page publique
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  ) : (
                    <Link
                      href={`/admin/events/${ev.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50"
                    >
                      Dossier validation ({ev.currentValidationLevel || ev.status})
                    </Link>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
