"use client";

import React from "react";
import Link from "next/link";
import { AppShell, type ShellUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { useLanguage } from "@/components/LanguageProvider";
import { TRANSLATIONS } from "@/lib/i18n";
import { CalendarDays, ClipboardList, FileText, Users, ArrowRight, ShieldAlert } from "lucide-react";

interface DashboardProps {
  user: ShellUser;
  roleLabel: string;
  canCreate: boolean;
  canReadAdmin: boolean;
  eventsCount: number;
  pendingN2Count: number;
  pendingN3Count: number;
  mySubmissionsCount: number;
  myAssignmentsCount: number;
  registrationsCount: number;
  recentEvents: Array<{
    id: string;
    slug: string;
    title: string;
    titleEn: string | null;
    titleAr: string | null;
    status: string;
    type: string;
    organizer: { name: string };
    _count: { submissions: number; registrations: number };
  }>;
}

export function DashboardClient(props: DashboardProps) {
  const { lang } = useLanguage();
  const d = TRANSLATIONS[lang].dashboard;

  return (
    <AppShell
      user={props.user}
      title={d.title}
      subtitle={`${d.welcome}, ${props.user.name} — ${props.roleLabel}`}
    >
      <div className="space-y-6">
        {props.user.globalRole === "N2" && props.pendingN2Count > 0 && (
          <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-[#C8252C] shrink-0" />
              <p className="text-sm font-medium text-[#A31B21]">
                <strong>{props.pendingN2Count}</strong> dossier(s) en attente de validation N2 (Doyen).
              </p>
            </div>
            <Link
              href="/admin/events"
              className="px-4 py-2 rounded-lg bg-[#C8252C] text-white text-xs font-semibold hover:bg-[#A31B21]"
            >
              {d.open}
            </Link>
          </div>
        )}

        {props.user.globalRole === "N3" && props.pendingN3Count > 0 && (
          <div className="p-4 rounded-xl bg-[#EBF7F0] border border-[#00843D]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-[#00843D] shrink-0" />
              <p className="text-sm font-medium text-[#00662F]">
                <strong>{props.pendingN3Count}</strong> dossier(s) validé(s) N2 en attente de validation finale N3 (Rectorat).
              </p>
            </div>
            <Link
              href="/admin/events"
              className="px-4 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
            >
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
              N2: {props.pendingN2Count} • N3: {props.pendingN3Count}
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
            <div className="divide-y divide-slate-100">
              {props.recentEvents.map((ev) => {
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
                        {ev.organizer.name} • {ev._count.submissions} • {ev._count.registrations}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {ev.status === "PUBLISHED" && (
                        <Link
                          href={`/events/${ev.slug}`}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {d.publicPage}
                        </Link>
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
                      ? "Lecture seule"
                      : "Aucun accès back-office"}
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
