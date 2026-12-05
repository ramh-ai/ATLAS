"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLanguage } from "@/components/LanguageProvider";
import { TRANSLATIONS } from "@/lib/i18n";
import {
  ArrowRight,
  CalendarDays,
  ClipboardCheck,
  ExternalLink,
  EyeOff,
  LogIn,
  MapPin,
  QrCode,
} from "lucide-react";

interface HomeEvent {
  id: string;
  slug: string;
  title: string;
  titleEn: string | null;
  titleAr: string | null;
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
  const { lang, theme } = useLanguage();
  const t = TRANSLATIONS[lang];
  const h = t.home;
  const dateLocale = lang === "en" ? "en-GB" : lang === "ar" ? "ar-DZ" : "fr-FR";
  const universityName = t.brandSub.split(" • ")[0];

  return (
    <div className="flex min-h-screen flex-col bg-[#F7FAF4] text-[#181D19]">
      <header className="sticky top-0 z-30 border-b border-[#BEC9BF] bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <Image
              src={theme === "dark" ? "/logo-ubma-wide.png" : "/logo-ubma.png"}
              alt="Université Badji Mokhtar Annaba"
              width={theme === "dark" ? 517 : 738}
              height={theme === "dark" ? 150 : 414}
              priority
              className="h-11 w-auto shrink-0 object-contain"
            />
            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              {theme === "light" && (
                <span className="font-semibold text-[#181D19]">{universityName}</span>
              )}
              <span className="rounded-full border border-[#BEC9BF] bg-[#F1F5EF] px-2.5 py-0.5 font-mono text-xs text-[#3F4942]">
                PUI – R6
              </span>
            </span>
          </Link>

          <nav aria-label="Actions principales" className="flex flex-wrap items-center gap-2">
            <LanguageSwitcher />
            <Link
              href="/agenda"
              className="inline-flex items-center justify-center gap-2 rounded-md border border-[#BEC9BF] bg-white px-3 py-2.5 text-sm font-semibold text-[#181D19] transition-colors hover:bg-[#F1F5EF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005030]"
            >
              <CalendarDays className="h-4 w-4 text-[#005030]" aria-hidden="true" />
              Agenda
            </Link>
            <Link
              href="/verify"
              className="inline-flex items-center justify-center gap-2 rounded-md border border-[#BEC9BF] bg-white px-3 py-2.5 text-sm font-semibold text-[#181D19] transition-colors hover:bg-[#F1F5EF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005030]"
            >
              <QrCode className="h-4 w-4 text-[#005030]" aria-hidden="true" />
              {t.verifyQr}
            </Link>
            <Link
              href={isLoggedIn ? "/dashboard" : "/login"}
              className={`inline-flex items-center justify-center gap-2 rounded-md border px-5 py-2.5 text-sm font-bold text-white shadow-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005030] ${
                theme === "dark"
                  ? "border-[#00843D] bg-[#00843D] hover:bg-[#00662F]"
                  : "border-[#005030] bg-[#005030] hover:bg-[#003921]"
              }`}
            >
              {isLoggedIn ? (
                <ArrowRight
                  className={`h-4 w-4 ${lang === "ar" ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              ) : (
                <LogIn
                  className={`h-4 w-4 ${lang === "ar" ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              )}
              {isLoggedIn ? t.mySpace : t.login}
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="border-b border-[#BEC9BF] bg-white">
          <div className="mx-auto flex max-w-5xl flex-col gap-7 px-5 py-12 sm:px-6 sm:py-16">
            <div className="flex max-w-3xl flex-col items-start gap-4">
              <span className="inline-flex items-center rounded-full border border-[#BEC9BF] bg-[#F1F5EF] px-3 py-1 text-xs font-medium text-[#3F4942]">
                {h.badge}
              </span>
              <h1 className="text-balance text-3xl font-bold leading-tight tracking-tight text-[#181D19] sm:text-5xl">
                {h.heroTitle}
              </h1>
              <p className="max-w-2xl text-base leading-7 text-[#3F4942] sm:text-lg">
                {h.heroDesc}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={isLoggedIn ? "/dashboard" : "/login"}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#005030] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#003921] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005030]"
                >
                  {isLoggedIn ? h.ctaDashboard : h.ctaDemo}
                  <ArrowRight
                    className={`h-4 w-4 ${lang === "ar" ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </Link>
                <a
                  href="#events"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-[#BEC9BF] bg-white px-5 py-2.5 text-sm font-semibold text-[#181D19] transition-colors hover:bg-[#F1F5EF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005030]"
                >
                  {h.ctaConf}
                </a>
              </div>
            </div>

            <div className="grid items-stretch gap-4 pt-2 md:grid-cols-3">
              <article className="flex h-full flex-col gap-3 rounded-xl border border-[#BEC9BF] bg-[#F1F5EF] p-5">
                <header className="flex items-center gap-3">
                  <ClipboardCheck className="h-5 w-5 text-[#005030]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[#181D19]">{h.w1Title}</h2>
                </header>
                <p className="text-sm leading-6 text-[#3F4942]">{h.w1Desc}</p>
              </article>
              <article className="flex h-full flex-col gap-3 rounded-xl border border-[#BEC9BF] bg-[#F1F5EF] p-5">
                <header className="flex items-center gap-3">
                  <EyeOff className="h-5 w-5 text-[#005030]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[#181D19]">{h.w2Title}</h2>
                </header>
                <p className="text-sm leading-6 text-[#3F4942]">{h.w2Desc}</p>
              </article>
              <article className="flex h-full flex-col gap-3 rounded-xl border border-[#BEC9BF] bg-[#F1F5EF] p-5">
                <header className="flex items-center gap-3">
                  <QrCode className="h-5 w-5 text-[#005030]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[#181D19]">{h.w3Title}</h2>
                </header>
                <p className="text-sm leading-6 text-[#3F4942]">{h.w3Desc}</p>
              </article>
            </div>
          </div>
        </section>

        <section
          id="events"
          className="mx-auto flex max-w-5xl flex-col gap-6 px-5 py-12 sm:px-6 sm:py-16"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-2xl font-semibold tracking-tight text-[#181D19] sm:text-3xl">
                {h.publishedHeading}
              </h2>
              <p className="text-sm leading-6 text-[#3F4942]">{h.publishedSub}</p>
            </div>
            <Link
              href="/api/docs"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#005030] hover:underline"
            >
              {h.swaggerLink}
              <ArrowRight
                className={`h-4 w-4 ${lang === "ar" ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </Link>
          </div>

          {publishedEvents.length === 0 ? (
            <div className="rounded-xl border border-[#BEC9BF] bg-white p-8 text-center text-sm text-[#3F4942]">
              {h.emptyEvents}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {publishedEvents.map((ev) => {
                const evTitle =
                  lang === "en" && ev.titleEn
                    ? ev.titleEn
                    : lang === "ar" && ev.titleAr
                      ? ev.titleAr
                      : ev.title;
                const evObjectives =
                  lang === "en" && ev.objectivesEn ? ev.objectivesEn : ev.objectives;

                return (
                  <article
                    key={ev.id}
                    className="flex flex-col justify-between gap-5 rounded-xl border border-[#BEC9BF] bg-white p-5 transition-colors hover:bg-[#FAFDF7] sm:p-6 md:flex-row md:items-center"
                  >
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold leading-snug text-[#181D19]">
                          {evTitle}
                        </h3>
                        {ev.callOpen && (
                          <span className="inline-flex items-center rounded-full bg-[#C9EBD3] px-2.5 py-0.5 text-xs font-medium text-[#1A3626]">
                            {h.callOpen}
                          </span>
                        )}
                      </div>
                      <p className="max-w-3xl text-sm leading-6 text-[#3F4942]">
                        {evObjectives}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-[#3F4942]">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="h-4 w-4 text-[#005030]" aria-hidden="true" />
                          {new Date(ev.startDate).toLocaleDateString(dateLocale)} –{" "}
                          {new Date(ev.endDate).toLocaleDateString(dateLocale)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-4 w-4 text-[#752D32]" aria-hidden="true" />
                          {ev.venue}
                        </span>
                      </div>
                    </div>

                    <Link
                      href={`/events/${ev.slug}`}
                      className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-md bg-[#005030] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#003921] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005030] md:self-center"
                    >
                      {h.openPage}
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[#BEC9BF] bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-6 sm:px-6">
          <span className="text-xs text-[#3F4942]">{h.footer}</span>
          <nav aria-label="Liens utiles" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/verify" className="text-xs text-[#3F4942] hover:text-[#181D19]">
              {h.footerVerify}
            </Link>
            <Link href="/api/docs" className="text-xs text-[#3F4942] hover:text-[#181D19]">
              {h.footerDocs}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
