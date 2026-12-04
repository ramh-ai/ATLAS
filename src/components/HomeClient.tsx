"use client";

import React from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLanguage } from "@/components/LanguageProvider";
import { TRANSLATIONS } from "@/lib/i18n";
import { CalendarDays, MapPin, ShieldCheck, ArrowRight, FileCheck2, QrCode } from "lucide-react";

interface HomeEvent {
  id: string;
  slug: string;
  title: string;
  titleEn: string | null;
  titleAr: string | null;
  type: string;
  callOpen: boolean;
  startDate: string;
  endDate: string;
  venue: string;
  objectives: string;
  objectivesEn: string | null;
  _count: { themes: number; submissions: number; registrations: number };
}

export function HomeClient({
  isLoggedIn,
  publishedEvents,
}: {
  isLoggedIn: boolean;
  publishedEvents: HomeEvent[];
}) {
  const { lang } = useLanguage();
  const t = TRANSLATIONS[lang];
  const h = t.home;

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <div className="h-1.5 w-full flex">
        <div className="flex-1 bg-[#00843D]" />
        <div className="flex-1 bg-white" />
        <div className="flex-1 bg-[#C8252C]" />
      </div>

      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/logo-ubma.png"
              alt="Logo Université Badji Mokhtar Annaba"
              className="w-11 h-11 object-contain shrink-0"
            />
            <div>
              <p className="text-sm font-extrabold text-[#00843D] leading-tight">
                {t.brandSub}
              </p>
              <p className="text-xs text-slate-600 hidden sm:block">{t.brandTagline}</p>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            <Link
              href="/verify"
              className="px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold text-[#C8252C] border border-[#C8252C]/30 hover:bg-[#FDF2F2]"
            >
              {t.verifyQr}
            </Link>
            <Link
              href={isLoggedIn ? "/dashboard" : "/login"}
              className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-[#00843D] text-white hover:bg-[#00662F]"
            >
              {isLoggedIn ? t.mySpace : t.login}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="bg-gradient-to-br from-[#00662F] via-[#00843D] to-[#C8252C] text-white py-12 sm:py-16 px-4">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <img
                src="/logo-ubma-wide.png"
                alt="Université Badji Mokhtar Annaba"
                className="h-14 sm:h-16 w-auto object-contain"
              />
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-white text-[#C8252C] shadow-sm">
                {h.badge}
              </span>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                {h.heroTitle}
              </h1>
              <p className="text-base sm:text-lg text-white/90 max-w-2xl leading-relaxed">
                {h.heroDesc}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href={isLoggedIn ? "/dashboard" : "/login"}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold bg-white text-[#00843D] hover:bg-slate-100 transition-colors shadow-sm"
                >
                  {isLoggedIn ? h.ctaDashboard : h.ctaDemo}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/events/ciisd-2026"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold bg-[#C8252C] hover:bg-[#A31B21] text-white border border-white/30 transition-colors"
                >
                  {h.ctaConf}
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 grid sm:grid-cols-2 lg:grid-cols-1 gap-3">
              <div className="p-4 rounded-xl bg-white text-slate-900 shadow-sm border-s-4 border-[#00843D]">
                <div className="flex items-center gap-2 text-[#00843D] font-bold text-sm">
                  <ShieldCheck className="w-4 h-4" />
                  {h.w1Title}
                </div>
                <p className="text-xs text-slate-600 mt-1">{h.w1Desc}</p>
              </div>
              <div className="p-4 rounded-xl bg-white text-slate-900 shadow-sm border-s-4 border-[#C8252C]">
                <div className="flex items-center gap-2 text-[#C8252C] font-bold text-sm">
                  <FileCheck2 className="w-4 h-4" />
                  {h.w2Title}
                </div>
                <p className="text-xs text-slate-600 mt-1">{h.w2Desc}</p>
              </div>
              <div className="p-4 rounded-xl bg-white text-slate-900 shadow-sm border-s-4 border-[#00843D] sm:col-span-2 lg:col-span-1">
                <div className="flex items-center gap-2 text-[#00843D] font-bold text-sm">
                  <QrCode className="w-4 h-4" />
                  {h.w3Title}
                </div>
                <p className="text-xs text-slate-600 mt-1">{h.w3Desc}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Published Events */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{h.publishedHeading}</h2>
              <p className="text-sm text-slate-600">{h.publishedSub}</p>
            </div>
            <Link href="/api/docs" className="text-sm font-semibold text-[#C8252C] hover:underline">
              {h.swaggerLink}
            </Link>
          </div>

          {publishedEvents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-600">
              {h.emptyEvents}
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {publishedEvents.map((ev) => {
                const evTitle =
                  lang === "en" && ev.titleEn
                    ? ev.titleEn
                    : lang === "ar" && ev.titleAr
                      ? ev.titleAr
                      : ev.title;
                const evObj = lang === "en" && ev.objectivesEn ? ev.objectivesEn : ev.objectives;
                return (
                  <article
                    key={ev.id}
                    className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        <StatusBadge status={ev.type} />
                        {ev.callOpen && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EBF7F0] text-[#00662F] border border-[#00843D]/30">
                            {h.callOpen}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 leading-snug">{evTitle}</h3>
                      <p className="text-sm text-slate-600 mt-2 line-clamp-3">{evObj}</p>
                      <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                        <div className="flex items-center gap-2">
                          <CalendarDays className="w-4 h-4 text-[#00843D] shrink-0" />
                          <span>
                            {new Date(ev.startDate).toLocaleDateString(
                              lang === "en" ? "en-GB" : "fr-FR"
                            )}{" "}
                            –{" "}
                            {new Date(ev.endDate).toLocaleDateString(
                              lang === "en" ? "en-GB" : "fr-FR"
                            )}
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
                        {ev._count.themes} {h.themes} • {ev._count.submissions} {h.submissions}
                      </span>
                      <Link
                        href={`/events/${ev.slug}`}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[#00843D] hover:underline"
                      >
                        {h.openPage}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 py-6 px-4 text-center text-xs text-slate-600">
        {h.footer}
      </footer>
    </div>
  );
}
