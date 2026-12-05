"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import {
  CalendarDays,
  MapPin,
  Users,
  BookOpen,
  FilePlus2,
  UserCheck,
  Clock,
  ShieldCheck,
  ArrowLeft,
} from "lucide-react";

interface PublicEventProps {
  event: {
    id: string;
    slug: string;
    title: string;
    titleEn: string | null;
    titleAr: string | null;
    type: string;
    format?: string;
    startDate: string;
    endDate: string;
    submissionDeadline: string | null;
    venue: string;
    roomCode: string | null;
    objectives: string;
    objectivesEn: string | null;
    callOpen: boolean;
    callGuidelines: string | null;
    feePresenter: number;
    feeListener: number;
    feeStudent: number;
    feePresenterOnline?: number;
    feeListenerOnline?: number;
    feeStudentOnline?: number;
    programmeJson: Array<{ time: string; title: string; speaker?: string }> | null;
    faculty?: { code: string; name: string } | null;
    organizer: { name: string; affiliation: string };
    themes: Array<{ id: string; title: string; titleEn: string | null; titleAr: string | null; description: string | null }>;
    committee: Array<{ id: string; name: string; affiliation: string; isExternal: boolean; role: string }>;
    organizingCommittee?: Array<{ id: string; name: string; affiliation: string; role: string }>;
    invitedSpeakers?: Array<{ id: string; name: string; affiliation: string; topic: string | null; mode: string }>;
    sessions?: Array<{
      id: string;
      title: string;
      type: string;
      startTime: string;
      endTime: string;
      roomCode: string | null;
      visioUrl: string | null;
      chairName: string | null;
      presentations: Array<{
        id: string;
        speakerMode: string;
        invitedSpeaker: { name: string; affiliation: string; topic: string | null } | null;
        submission: {
          id: string;
          number: string;
          title: string;
          authors: Array<{ name: string; affiliation: string }>;
        } | null;
      }>;
    }>;
    submissions: Array<{
      id: string;
      number: string;
      title: string;
      authors?: Array<{ name: string; affiliation: string }>;
      theme: { title: string; titleEn: string | null };
    }>;
  };
}

const DICT = {
  fr: {
    back: "Toutes les manifestations",
    verify: "Vérifier une attestation",
    presentation: "Présentation & Objectifs",
    themes: "Thématiques scientifiques",
    keyDates: "Dates clés",
    startEnd: "Dates de la manifestation",
    deadline: "Date limite de soumission",
    venue: "Lieu",
    organizer: "Organisation",
    committee: "Comité scientifique",
    president: "Président(e)",
    evaluator: "Membre / Évaluateur",
    external: "Externe",
    programme: "Programme scientifique",
    fees: "Tarifs d'inscription",
    presenter: "Communicant",
    listener: "Auditeur",
    student: "Étudiant",
    submitPaper: "Soumettre une communication",
    registerNow: "S'inscrire maintenant",
    callOpenBadge: "Appel à communications ouvert",
    callClosedBadge: "Appel clôturé",
    acceptedPapers: "Communications retenues",
    defaultSchedule: [
      { time: "08:30 – 09:30", title: "Accueil des participants & remise des badges (ATS)" },
      { time: "09:30 – 10:30", title: "Cérémonie d'ouverture & conférence plénière inaugurale" },
      { time: "10:45 – 12:30", title: "Sessions parallèles & présentations scientifiques" },
      { time: "14:00 – 16:30", title: "Ateliers thématiques & table ronde de clôture" },
    ],
  },
  en: {
    back: "All scientific events",
    verify: "Verify a certificate",
    presentation: "Overview & Objectives",
    themes: "Scientific Tracks & Themes",
    keyDates: "Key Dates",
    startEnd: "Conference Dates",
    deadline: "Submission Deadline",
    venue: "Venue",
    organizer: "Organized by",
    committee: "Scientific Committee",
    president: "Chair",
    evaluator: "Committee Member / Reviewer",
    external: "External",
    programme: "Scientific Programme",
    fees: "Registration Fees",
    presenter: "Presenter",
    listener: "Listener",
    student: "Student",
    submitPaper: "Submit a Paper",
    registerNow: "Register Now",
    callOpenBadge: "Call for Papers Open",
    callClosedBadge: "Call Closed",
    acceptedPapers: "Accepted Papers",
    defaultSchedule: [
      { time: "08:30 – 09:30", title: "Participant Check-in & Badge Pickup (ATS)" },
      { time: "09:30 – 10:30", title: "Opening Ceremony & Keynote Address" },
      { time: "10:45 – 12:30", title: "Parallel Scientific Sessions" },
      { time: "14:00 – 16:30", title: "Workshops & Closing Panel" },
    ],
  },
  ar: {
    back: "جميع التظاهرات العلمية",
    verify: "التحقق من شهادة",
    presentation: "تقديم وأهداف التظاهرة",
    themes: "المحاور العلمية",
    keyDates: "التواريخ المهمة",
    startEnd: "تاريخ التظاهرة",
    deadline: "آخر أجل للإيداع",
    venue: "المكان",
    organizer: "التنظيم",
    committee: "اللجنة العلمية",
    president: "رئيس اللجنة",
    evaluator: "عضو / محكّم",
    external: "خارجي",
    programme: "البرنامج العلمي",
    fees: "رسوم التسجيل",
    presenter: "باحث مشارك بمداخلة",
    listener: "مستمع",
    student: "طالب",
    submitPaper: "إيداع ورقة بحثية",
    registerNow: "التسجيل الآن",
    callOpenBadge: "دعوة تقديم الأوراق مفتوحة",
    callClosedBadge: "انتهى أجل الإيداع",
    acceptedPapers: "المداخلات المقبولة",
    defaultSchedule: [
      { time: "08:30 – 09:30", title: "استقبال المشاركين وتسليم الشارات" },
      { time: "09:30 – 10:30", title: "الجلسة الافتتاحية والمحاضرة الرئيسية" },
      { time: "10:45 – 12:30", title: "الجلسات العلمية الموازية" },
      { time: "14:00 – 16:30", title: "ورشات العمل والاختتام" },
    ],
  },
};

export function PublicEventView({ event }: PublicEventProps) {
  const { lang } = useLanguage();
  const isInternational = event.type === "INTERNATIONAL_CONF";
  // Preserve default EN display for international conferences if user hasn't forced FR/AR, otherwise follow site lang
  const effectiveLang = lang;
  const t = DICT[effectiveLang];
  const isRtl = effectiveLang === "ar";

  const displayTitle =
    effectiveLang === "en" && event.titleEn
      ? event.titleEn
      : effectiveLang === "ar" && event.titleAr
        ? event.titleAr
        : isInternational && event.titleEn && effectiveLang === "fr"
          ? event.title
          : event.title;

  const displayObjectives =
    effectiveLang === "en" && event.objectivesEn ? event.objectivesEn : event.objectives;

  const programmeItems: Array<{ time: string; title: string; speaker?: string }> =
    Array.isArray(event.programmeJson) && event.programmeJson.length > 0
      ? event.programmeJson
      : t.defaultSchedule;

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-white text-slate-900 flex flex-col">
      <div className="h-1.5 w-full flex">
        <div className="flex-1 bg-[#00843D]" />
        <div className="flex-1 bg-white" />
        <div className="flex-1 bg-[#C8252C]" />
      </div>
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/logo-ubma-wide.png" alt="Logo UBMA" className="h-9 w-auto max-w-[160px] object-contain" />
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#00843D] hover:underline">
              <ArrowLeft className="w-4 h-4" />
              {t.back}
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LanguageSwitcher />

            <Link
              href="/verify"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#00843D]" />
              {t.verify}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="bg-gradient-to-br from-[#00662F] via-[#00843D] to-[#C8252C] text-white py-10 sm:py-14 px-4">
        <div className="max-w-6xl mx-auto space-y-4">
          <img
            src="/logo-ubma-wide.png"
            alt="Université Badji Mokhtar Annaba"
            className="h-12 sm:h-14 w-auto object-contain"
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white text-[#C8252C]">
              PUI – R6 • {event.type.replace(/_/g, " ")}
            </span>
            {event.format && (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/20 text-white border border-white/40">
                {event.format === "HYBRID" ? "Hybride" : event.format === "ONLINE" ? "En ligne" : "Présentiel"}
              </span>
            )}
            {event.faculty && (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/15 text-white border border-white/30">
                {event.faculty.code}
              </span>
            )}
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                event.callOpen
                  ? "bg-white/20 text-white border-white/40"
                  : "bg-slate-900/40 text-white border-white/20"
              }`}
            >
              {event.callOpen ? t.callOpenBadge : t.callClosedBadge}
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight max-w-4xl">
            {displayTitle}
          </h1>

          <div className="flex flex-wrap gap-4 text-xs sm:text-sm text-white/90 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-white" />
              {new Date(event.startDate).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR")} –{" "}
              {new Date(event.endDate).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-white" />
              {event.venue}
            </span>
          </div>

          <div className="flex flex-wrap gap-3 pt-3">
            {event.callOpen && (
              <Link
                href={`/submissions/new?eventId=${event.id}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8252C] hover:bg-[#A31B21] text-white font-semibold text-sm transition-colors shadow-sm"
              >
                <FilePlus2 className="w-4 h-4" />
                {t.submitPaper}
              </Link>
            )}
            <Link
              href={`/register/${event.slug}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#00843D] hover:bg-slate-100 font-semibold text-sm transition-colors shadow-sm"
            >
              <UserCheck className="w-4 h-4" />
              {t.registerNow}
            </Link>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto w-full px-4 py-8 sm:py-10 grid lg:grid-cols-12 gap-6 flex-1">
        <div className="lg:col-span-8 space-y-6">
          {/* Presentation */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-3 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#00843D]" />
              {t.presentation}
            </h2>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">{displayObjectives}</p>
            {event.callGuidelines && (
              <div className="mt-4 p-3.5 rounded-xl bg-[#EBF7F0] border border-[#00843D]/30 text-xs sm:text-sm text-[#00662F]">
                {event.callGuidelines}
              </div>
            )}
          </section>

          {/* Themes */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-4">{t.themes}</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {event.themes.map((th, i) => (
                <div key={th.id} className="p-4 rounded-xl bg-white border border-slate-200 border-l-4 border-l-[#00843D]">
                  <span className="text-xs font-bold text-[#C8252C]">Track 0{i + 1}</span>
                  <h3 className="font-bold text-slate-900 text-sm mt-1">
                    {lang === "en" && th.titleEn
                      ? th.titleEn
                      : lang === "ar" && th.titleAr
                        ? th.titleAr
                        : th.title}
                  </h3>
                  {th.description && <p className="text-xs text-slate-600 mt-1">{th.description}</p>}
                </div>
              ))}
            </div>
          </section>

          {/* Scientific Committee */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Users className="w-5 h-5 text-[#00843D]" />
              {t.committee}
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {event.committee.map((m) => (
                <div key={m.id} className="p-3.5 rounded-xl border border-slate-200 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-slate-900">{m.name}</p>
                    <p className="text-xs text-slate-600">{m.affiliation}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="px-2 py-0.5 rounded bg-[#EBF7F0] text-[#00662F] text-[11px] font-semibold border border-[#00843D]/30">
                      {m.role === "PRESIDENT" ? t.president : t.evaluator}
                    </span>
                    {m.isExternal && (
                      <span className="px-2 py-0.5 rounded bg-[#FDF2F2] text-[#C8252C] text-[10px] font-semibold border border-[#C8252C]/30">
                        {t.external}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Programme */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#00843D]" />
              {t.programme}
            </h2>
            <div className="space-y-3">
              {event.sessions && event.sessions.length > 0 ? (
                event.sessions.map((sess) => (
                  <div id={`session-${sess.id}`} key={sess.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase text-[#00662F]">
                          {sess.type} • {new Date(sess.startTime).toLocaleDateString("fr-FR")}{" "}
                          {new Date(sess.startTime).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                          {" – "}
                          {new Date(sess.endTime).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900">{sess.title}</h3>
                      </div>
                      <div className="text-xs text-slate-600 text-right">
                        {sess.roomCode && <span className="font-mono">Salle : {sess.roomCode}</span>}
                        {sess.chairName && <p>Présidence : {sess.chairName}</p>}
                      </div>
                    </div>
                    {sess.presentations.length > 0 && (
                      <ul className="space-y-1.5 pt-2 border-t border-slate-200 text-xs">
                        {sess.presentations.map((p) => (
                          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                            {p.invitedSpeaker ? (
                              <span>
                                <strong className="text-[#00662F]">[Invité] {p.invitedSpeaker.name}</strong> ({p.invitedSpeaker.affiliation})
                                {p.invitedSpeaker.topic ? ` — ${p.invitedSpeaker.topic}` : ""}
                              </span>
                            ) : p.submission ? (
                              <span>
                                <strong className="font-mono text-slate-800">[{p.submission.number}]</strong>{" "}
                                {p.submission.title} —{" "}
                                <span className="text-slate-600">
                                  {p.submission.authors.map((a) => `${a.name} (${a.affiliation})`).join(", ")}
                                </span>
                              </span>
                            ) : null}
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold">
                              {p.speakerMode === "REMOTE" ? "À distance" : "Sur place"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))
              ) : (
                programmeItems.map((slot, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="font-mono text-xs font-bold text-[#00662F] shrink-0">{slot.time}</span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{slot.title}</p>
                      {slot.speaker && <p className="text-xs text-slate-600">{slot.speaker}</p>}
                    </div>
                  </div>
                ))
              )}
            </div>

            {event.submissions.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-200">
                <h3 className="text-sm font-bold text-slate-900 mb-2">
                  {t.acceptedPapers} ({event.submissions.length})
                </h3>
                <ul className="space-y-2 text-xs">
                  {event.submissions.map((s) => (
                    <li key={s.id} className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200">
                      <span className="font-mono font-bold text-emerald-900 mr-2">{s.number}</span>
                      <span className="font-semibold text-slate-900">{s.title}</span>
                      {s.authors && s.authors.length > 0 && (
                        <span className="block text-slate-700 mt-0.5">
                          {s.authors.map((a) => `${a.name} (${a.affiliation})`).join(", ")}
                        </span>
                      )}
                      <span className="block text-slate-600 mt-0.5">
                        {lang === "en" && s.theme.titleEn ? s.theme.titleEn : s.theme.title}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900">{t.keyDates}</h2>
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">{t.startEnd}</p>
                <p className="font-semibold text-slate-900">
                  {new Date(event.startDate).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR")} →{" "}
                  {new Date(event.endDate).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR")}
                </p>
              </div>
              {event.submissionDeadline && (
                <div>
                  <p className="text-xs text-slate-500">{t.deadline}</p>
                  <p className="font-semibold text-[#C8252C]">
                    {new Date(event.submissionDeadline).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR")}
                  </p>
                </div>
              )}
              <div>
                <p className="text-xs text-slate-500">{t.venue}</p>
                <p className="font-semibold text-slate-900">{event.venue}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t.organizer}</p>
                <p className="font-semibold text-slate-900">
                  {event.organizer.name} ({event.organizer.affiliation})
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">{t.fees}</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">{t.presenter}</span>
                <span className="font-bold text-slate-900">{event.feePresenter.toLocaleString("fr-FR")} DZD</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">{t.listener}</span>
                <span className="font-bold text-slate-900">{event.feeListener.toLocaleString("fr-FR")} DZD</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-600">{t.student}</span>
                <span className="font-bold text-slate-900">{event.feeStudent.toLocaleString("fr-FR")} DZD</span>
              </div>
            </div>
              <Link
                href={`/register/${event.slug}`}
                className="mt-2 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white text-sm font-semibold"
              >
              <UserCheck className="w-4 h-4" />
              {t.registerNow}
            </Link>
          </div>
        </aside>
      </main>
    </div>
  );
}
