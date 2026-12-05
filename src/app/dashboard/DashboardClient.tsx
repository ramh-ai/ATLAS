"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell, type ShellUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { InterestToggle } from "@/components/InterestToggle";
import { useLanguage } from "@/components/LanguageProvider";
import { TRANSLATIONS } from "@/lib/i18n";
import {
  CalendarDays,
  ClipboardList,
  FileText,
  Users,
  ArrowRight,
  ShieldAlert,
  Building2,
  SlidersHorizontal,
} from "lucide-react";

interface OrganizerMetric {
  eventId: string;
  slug: string;
  title: string;
  status: string;
  type: string;
  faculty: { id: string; code: string; name: string } | null;
  totalSubmissions: number;
  submissionsByStatus: Record<string, number>;
  totalAssignments: number;
  completedAssignments: number;
  evaluationProgress: number;
  totalRegistrations: number;
  registrationsByCategory: Record<string, number>;
  paidCount: number;
  paymentRate: number;
  checkedInCount: number;
  estimatedBudget: number;
  allocatedBudget: number | null;
  revenueCollected: number | null;
}

interface FacultyDashboardData {
  faculty: {
    id: string;
    code: string;
    name: string;
    departmentsCount: number;
    laboratoriesCount: number;
  };
  eventsCount: number;
  nationalIntlCount: number;
  byStatus: Record<string, number>;
  totalParticipants: number;
  totalEstimatedBudget: number;
  totalAllocatedBudget: number;
  events: Array<{
    id: string;
    slug: string;
    title: string;
    type: string;
    status: string;
    departmentName: string | null;
    laboratoryName: string | null;
    participantsCount: number;
    submissionsCount: number;
    estimatedBudget: number;
    allocatedBudget: number | null;
  }>;
}

interface RectorateDashboardData {
  faculties: FacultyDashboardData[];
  totals: {
    totalEvents: number;
    totalNationalIntl: number;
    totalParticipants: number;
    totalEstimatedBudget: number;
    totalAllocatedBudget: number;
  };
}

interface SettingsData {
  delayInternationalDays: number;
  delayNationalDays: number;
  delayLocalDays: number;
  reviewDelayDays: number;
  paymentDeadlineDays: number;
  paymentReminderDays: number;
  maxSubmissionsPerAuthor: number;
  maxAbstractWords: number;
  maxPdfSizeMb: number;
}

interface DashboardProps {
  user: ShellUser;
  roleLabel: string;
  canCreate: boolean;
  canReadAdmin: boolean;
  eventsCount: number;
  pendingN1Count: number;
  pendingN2Count: number;
  pendingN3Count: number;
  mySubmissionsCount: number;
  myAssignmentsCount: number;
  registrationsCount: number;
  savedEventIds: string[];
  recentEvents: Array<{
    id: string;
    slug: string;
    title: string;
    titleEn: string | null;
    titleAr: string | null;
    status: string;
    type: string;
    facultyId: string | null;
    organizer: { name: string };
    _count: { submissions: number; registrations: number };
  }>;
  faculties: Array<{
    id: string;
    code: string;
    name: string;
    nameEn: string | null;
    nameAr: string | null;
  }>;
  organizerMetrics: OrganizerMetric[];
  facultyDashboard: FacultyDashboardData | null;
  rectorateDashboard: RectorateDashboardData | null;
  systemSettings: SettingsData;
}

export function DashboardClient(props: DashboardProps) {
  const router = useRouter();
  const { lang, dir } = useLanguage();
  const d = TRANSLATIONS[lang].dashboard;

  const [eventTypeFilter, setEventTypeFilter] = useState("");
  const [facultyFilter, setFacultyFilter] = useState("");
  const [settings, setSettings] = useState<SettingsData>(props.systemSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const eventTypes = Object.keys(d.eventTypeLabels) as Array<keyof typeof d.eventTypeLabels>;
  const filteredEvents = useMemo(
    () =>
      props.recentEvents.filter(
        (event) =>
          (!eventTypeFilter || event.type === eventTypeFilter) &&
          (!facultyFilter || event.facultyId === facultyFilter)
      ),
    [props.recentEvents, eventTypeFilter, facultyFilter]
  );

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        setSettingsMsg("Paramètres réglementaires mis à jour et journalisés.");
        router.refresh();
      }
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <AppShell
      user={props.user}
      title={d.title}
      subtitle={`${d.welcome}, ${props.user.name} — ${props.roleLabel}`}
    >
      <div className="space-y-6">
        {/* Validation Alerts */}
        {(props.user.globalRole === "N1" || props.user.globalRole === "N4") && props.pendingN1Count > 0 && (
          <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-[#C8252C] shrink-0" />
              <p className="text-sm font-medium text-[#A31B21]">
                <strong>{props.pendingN1Count}</strong> dossier(s) en attente de validation N1/N4.
              </p>
            </div>
            <Link href="/admin/events" className="px-4 py-2 rounded-lg bg-[#C8252C] text-white text-xs font-semibold hover:bg-[#A31B21]">
              {d.open}
            </Link>
          </div>
        )}

        {props.user.globalRole === "N2" && props.pendingN2Count > 0 && (
          <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-[#C8252C] shrink-0" />
              <p className="text-sm font-medium text-[#A31B21]">
                <strong>{props.pendingN2Count}</strong> dossier(s) en attente de validation N2 (Doyen).
              </p>
            </div>
            <Link href="/admin/events" className="px-4 py-2 rounded-lg bg-[#C8252C] text-white text-xs font-semibold hover:bg-[#A31B21]">
              {d.open}
            </Link>
          </div>
        )}

        {props.user.globalRole === "N3" && props.pendingN3Count > 0 && (
          <div className="p-4 rounded-xl bg-[#EBF7F0] border border-[#00843D]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-[#00843D] shrink-0" />
              <p className="text-sm font-medium text-[#00662F]">
                <strong>{props.pendingN3Count}</strong> dossier(s) en attente de validation finale N3 (Rectorat).
              </p>
            </div>
            <Link href="/admin/events" className="px-4 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]">
              {d.open}
            </Link>
          </div>
        )}

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
              <span>{d.kpiEvents}</span>
              <CalendarDays className="w-4 h-4 text-[#00843D]" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">{props.eventsCount}</p>
            <p className="text-xs text-slate-500 mt-1">
              N1/N4: {props.pendingN1Count} • N2: {props.pendingN2Count} • N3: {props.pendingN3Count}
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
              <span>{d.kpiSubmissions}</span>
              <FileText className="w-4 h-4 text-[#C8252C]" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">{props.mySubmissionsCount}</p>
            <p className="text-xs text-slate-500 mt-1">{d.kpiSubmissionsSub}</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
              <span>{d.kpiReviews}</span>
              <ClipboardList className="w-4 h-4 text-[#C8252C]" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">{props.myAssignmentsCount}</p>
            <p className="text-xs text-slate-500 mt-1">{d.kpiReviewsSub}</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
              <span>{d.kpiRegistrations}</span>
              <Users className="w-4 h-4 text-[#00843D]" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">{props.registrationsCount}</p>
            <p className="text-xs text-slate-500 mt-1">{d.kpiRegistrationsSub}</p>
          </div>
        </div>

        {/* M7 RECTORATE (N3) DASHBOARD — 8 Faculties Comparison */}
        {props.rectorateDashboard && (
          <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#00843D]" />
                  Tableau de bord Rectorat (N3) — Comparatif des 8 facultés
                </h2>
                <p className="text-xs text-slate-600">
                  Totaux consolidés strictement cohérents avec les tableaux de chaque faculté.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-xs">
                <span className="px-3 py-1.5 rounded-lg bg-[#EBF7F0] text-[#00662F] font-bold">
                  Événements : {props.rectorateDashboard.totals.totalEvents} (Nat./Int. :{" "}
                  {props.rectorateDashboard.totals.totalNationalIntl})
                </span>
                <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-900 font-bold">
                  Participants : {props.rectorateDashboard.totals.totalParticipants}
                </span>
                <span className="px-3 py-1.5 rounded-lg bg-[#FDF2F2] text-[#A31B21] font-bold">
                  Budget alloué :{" "}
                  {props.rectorateDashboard.totals.totalAllocatedBudget.toLocaleString("fr-FR")} DZD
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                    <th className="py-2.5 px-3">Faculté</th>
                    <th className="py-2.5 px-3">Événements</th>
                    <th className="py-2.5 px-3">Conf. Nat. / Int.</th>
                    <th className="py-2.5 px-3">Participants</th>
                    <th className="py-2.5 px-3">Budget estimé</th>
                    <th className="py-2.5 px-3">Budget alloué</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {props.rectorateDashboard.faculties.map((f) => (
                    <tr key={f.faculty.id}>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {f.faculty.code} — {f.faculty.name}
                      </td>
                      <td className="py-2.5 px-3">{f.eventsCount}</td>
                      <td className="py-2.5 px-3">{f.nationalIntlCount}</td>
                      <td className="py-2.5 px-3">{f.totalParticipants}</td>
                      <td className="py-2.5 px-3 font-mono">
                        {f.totalEstimatedBudget.toLocaleString("fr-FR")} DZD
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#00662F]">
                        {f.totalAllocatedBudget.toLocaleString("fr-FR")} DZD
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold border-t-2 border-slate-300">
                    <td className="py-2.5 px-3">TOTAL CONSOLIDÉ (8 facultés)</td>
                    <td className="py-2.5 px-3">{props.rectorateDashboard.totals.totalEvents}</td>
                    <td className="py-2.5 px-3">{props.rectorateDashboard.totals.totalNationalIntl}</td>
                    <td className="py-2.5 px-3">{props.rectorateDashboard.totals.totalParticipants}</td>
                    <td className="py-2.5 px-3 font-mono">
                      {props.rectorateDashboard.totals.totalEstimatedBudget.toLocaleString("fr-FR")} DZD
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#00662F]">
                      {props.rectorateDashboard.totals.totalAllocatedBudget.toLocaleString("fr-FR")} DZD
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Configurable System Settings (Rectorate) */}
            <form onSubmit={saveSettings} className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-[#00843D]" />
                  Paramètres réglementaires configurables (Rectorat)
                </h3>
                {settingsMsg && <span className="text-xs text-[#00843D] font-semibold">{settingsMsg}</span>}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div>
                  <label className="block text-slate-600 mb-1">Délai Int. (j)</label>
                  <input type="number" value={settings.delayInternationalDays} onChange={(e) => setSettings({ ...settings, delayInternationalDays: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded border border-slate-300" />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Délai Nat. (j)</label>
                  <input type="number" value={settings.delayNationalDays} onChange={(e) => setSettings({ ...settings, delayNationalDays: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded border border-slate-300" />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Délai Local (j)</label>
                  <input type="number" value={settings.delayLocalDays} onChange={(e) => setSettings({ ...settings, delayLocalDays: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded border border-slate-300" />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Paiement RG-08 (J-)</label>
                  <input type="number" value={settings.paymentDeadlineDays} onChange={(e) => setSettings({ ...settings, paymentDeadlineDays: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded border border-slate-300" />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Max soumissions/auteur</label>
                  <input type="number" value={settings.maxSubmissionsPerAuthor} onChange={(e) => setSettings({ ...settings, maxSubmissionsPerAuthor: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded border border-slate-300" />
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={savingSettings} className="px-3.5 py-1.5 rounded-lg bg-[#00843D] text-white text-xs font-semibold cursor-pointer">
                  Enregistrer les paramètres
                </button>
              </div>
            </form>
          </section>
        )}

        {/* M7 FACULTY (N2) DASHBOARD */}
        {props.facultyDashboard && (
          <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Tableau de bord Faculté (N2) — {props.facultyDashboard.faculty.code} ({props.facultyDashboard.faculty.name})
                </h2>
                <p className="text-xs text-slate-600">
                  Événements de vos départements et laboratoires uniquement ({props.facultyDashboard.eventsCount} manifestation(s)).
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-3 py-1 rounded-lg bg-[#EBF7F0] text-[#00662F] font-bold">
                  Participants : {props.facultyDashboard.totalParticipants}
                </span>
                <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-900 font-bold">
                  Budget alloué : {props.facultyDashboard.totalAllocatedBudget.toLocaleString("fr-FR")} DZD
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                    <th className="py-2 px-3">Manifestation</th>
                    <th className="py-2 px-3">Dép. / Labo</th>
                    <th className="py-2 px-3">Statut</th>
                    <th className="py-2 px-3">Participants</th>
                    <th className="py-2 px-3">Budget estimé</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {props.facultyDashboard.events.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        <Link href={`/admin/events/${ev.id}`} className="hover:underline text-[#00662F]">
                          {ev.title}
                        </Link>
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        {ev.laboratoryName || ev.departmentName || "Faculté"}
                      </td>
                      <td className="py-2 px-3">
                        <StatusBadge status={ev.status} />
                      </td>
                      <td className="py-2 px-3">{ev.participantsCount}</td>
                      <td className="py-2 px-3 font-mono">{ev.estimatedBudget.toLocaleString("fr-FR")} DZD</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* M7 ORGANIZER DASHBOARD */}
        {props.organizerMetrics.length > 0 && (
          <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              Tableau de bord Organisateur ({props.organizerMetrics.length} manifestation(s))
            </h2>
            <div className="grid md:grid-cols-2 gap-4">
              {props.organizerMetrics.map((m) => (
                <div key={m.eventId} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <StatusBadge status={m.status} />
                      <h3 className="font-bold text-sm text-slate-900 mt-1">{m.title}</h3>
                    </div>
                    <Link href={`/admin/events/${m.eventId}`} className="text-[#00843D] font-semibold hover:underline">
                      Gérer →
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <p className="text-slate-500">Soumissions ({m.totalSubmissions})</p>
                      <p className="font-semibold text-slate-900 mt-0.5">
                        Évaluations : {m.completedAssignments}/{m.totalAssignments} ({m.evaluationProgress}%)
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <p className="text-slate-500">Inscrits ({m.totalRegistrations})</p>
                      <p className="font-semibold text-slate-900 mt-0.5">
                        Paiement : {m.paymentRate}% • Présents : {m.checkedInCount}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <p className="text-slate-500">Budget prévisionnel</p>
                      <p className="font-mono font-bold text-slate-900 mt-0.5">
                        {m.estimatedBudget.toLocaleString("fr-FR")} DZD
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <p className="text-slate-500">Recettes (Org./Trésorier)</p>
                      <p className="font-mono font-bold text-[#00662F] mt-0.5">
                        {m.revenueCollected !== null
                          ? `${m.revenueCollected.toLocaleString("fr-FR")} DZD`
                          : "Accès restreint"}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recent Events & RBAC Card */}
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">{d.recentEvents}</h2>
              {props.canCreate && (
                <Link
                  href="/admin/events/new"
                  className="px-3 py-1.5 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
                >
                  {d.newProposal}
                </Link>
              )}
            </div>
            <div className="px-5 py-3 border-b border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500">{d.eventTypeFilters}</span>
                {(eventTypeFilter || facultyFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setEventTypeFilter("");
                      setFacultyFilter("");
                    }}
                    className="text-[11px] font-semibold text-[#00662F] hover:underline"
                  >
                    {d.clearFilters}
                  </button>
                )}
              </div>
              <div
                role="group"
                aria-label={d.eventTypeFilters}
                dir={dir}
                className="overflow-x-auto"
              >
                <div className="flex w-max flex-nowrap gap-1.5">
                  {eventTypes.map((type) => {
                    const selected = eventTypeFilter === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        aria-label={d.eventTypeLabels[type]}
                        aria-pressed={selected}
                        title={d.eventTypeLabels[type]}
                        onClick={() => setEventTypeFilter(selected ? "" : type)}
                        className={`inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-md border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00843D] ${
                          selected
                            ? "border-[#00843D] bg-[#EBF7F0] text-[#00662F]"
                            : "border-slate-200 bg-white text-slate-500 hover:border-[#00843D]/50 hover:text-[#00662F]"
                        }`}
                      >
                        {d.eventTypeLabels[type]}
                      </button>
                    );
                  })}
                </div>
              </div>
              <span className="block text-[11px] font-semibold text-slate-500">{d.facultyFilters}</span>
              <div
                role="group"
                aria-label={d.facultyFilters}
                dir={dir}
                className="overflow-x-auto"
              >
                <div className="flex w-max flex-nowrap gap-1.5">
                  {props.faculties.slice(0, 8).map((faculty, index) => {
                    const selected = facultyFilter === faculty.id;
                    const name =
                      lang === "ar"
                        ? faculty.nameAr || faculty.name
                        : lang === "en"
                          ? faculty.nameEn || faculty.name
                          : faculty.name;
                    const facultyNumber = new Intl.NumberFormat(lang).format(index + 1);
                    const label = `${d.facultyLabel} ${facultyNumber} — ${name}`;
                    return (
                      <button
                        key={faculty.id}
                        type="button"
                        aria-label={label}
                        aria-pressed={selected}
                        title={label}
                        onClick={() => setFacultyFilter(selected ? "" : faculty.id)}
                        className={`inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-md border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00843D] ${
                          selected
                            ? "border-[#00843D] bg-[#EBF7F0] text-[#00662F]"
                            : "border-slate-200 bg-white text-slate-500 hover:border-[#00843D]/50 hover:text-[#00662F]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[11px] text-slate-500" aria-live="polite">
                {d.matchingResults}: {filteredEvents.length}
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {filteredEvents.length === 0 && (
                <p className="p-4 text-sm text-slate-500">{d.noMatchingEvents}</p>
              )}
              {filteredEvents.map((ev) => {
                const evTitle =
                  lang === "en" && ev.titleEn
                    ? ev.titleEn
                    : lang === "ar" && ev.titleAr
                      ? ev.titleAr
                      : ev.title;
                return (
                  <div key={ev.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={ev.status} />
                        <StatusBadge status={ev.type} />
                      </div>
                      <p className="font-semibold text-slate-900 mt-1.5">{evTitle}</p>
                      <p className="text-xs text-slate-600">
                        {ev.organizer.name} • {ev._count.submissions} soum. • {ev._count.registrations} insc.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {ev.status === "PUBLISHED" && (
                        <>
                          <InterestToggle
                            type="EVENT"
                            itemId={ev.id}
                            initiallySaved={props.savedEventIds.includes(ev.id)}
                          />
                          <Link
                            href={`/events/${ev.slug}`}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {d.publicPage}
                          </Link>
                        </>
                      )}
                      {props.canReadAdmin && (
                        <Link
                          href={`/admin/events/${ev.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
                        >
                          {d.open}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h2 className="font-bold text-slate-900">{d.rbacTitle}</h2>
            <div className="text-xs space-y-2 text-slate-700">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="font-semibold text-slate-900">
                  {d.globalRole} : {props.user.globalRole}
                </p>
                <p className="text-slate-600 mt-0.5">{props.roleLabel}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="font-semibold text-slate-900">{d.eventMgmt}</p>
                <p className="text-slate-600 mt-0.5">
                  {props.canCreate
                    ? "Accès complet (création / gestion)"
                    : props.canReadAdmin
                      ? "Lecture / scan"
                      : "Espace participant"}
                </p>
              </div>
              {(props.user.committeeMemberships?.length ?? 0) > 0 && (
                <div className="p-2.5 rounded-lg bg-[#FDF2F2] border border-[#C8252C]/30">
                  <p className="font-semibold text-[#A31B21]">Comité (par événement)</p>
                  <ul className="mt-1 space-y-1 text-[#C8252C]">
                    {props.user.committeeMemberships!.map((m) => (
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
