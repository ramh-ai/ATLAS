"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AppShell, type ShellUser } from "@/components/AppShell";
import { InterestToggle } from "@/components/InterestToggle";
import { StatusBadge } from "@/components/StatusBadge";
import { useLanguage } from "@/components/LanguageProvider";
import { TRANSLATIONS } from "@/lib/i18n";

interface SavedEvent {
  id: string;
  slug: string;
  title: string;
  titleEn: string | null;
  titleAr: string | null;
  type: string;
  status: string;
  startDate: string;
  endDate: string;
  venue: string;
}

interface SavedSubmission {
  id: string;
  number: string;
  title: string;
  status: string;
  version: number;
  event: { title: string };
}

export function InterestsClient({
  user,
  events: initialEvents,
  submissions: initialSubmissions,
}: {
  user: ShellUser;
  events: SavedEvent[];
  submissions: SavedSubmission[];
}) {
  const { lang } = useLanguage();
  const t = TRANSLATIONS[lang].interests;
  const [events, setEvents] = useState(initialEvents);
  const [submissions, setSubmissions] = useState(initialSubmissions);

  function getEventTitle(event: SavedEvent) {
    if (lang === "en" && event.titleEn) return event.titleEn;
    if (lang === "ar" && event.titleAr) return event.titleAr;
    return event.title;
  }

  return (
    <AppShell user={user} title={t.title} subtitle={t.subtitle}>
      <div className="space-y-8">
        <section aria-labelledby="saved-events-heading" className="space-y-4">
          <h2 id="saved-events-heading" className="text-lg font-bold text-slate-900">
            {t.eventsHeading} ({events.length})
          </h2>
          {events.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
              {t.emptyEvents}
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {events.map((event) => (
                <article
                  key={event.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={event.status} />
                    <StatusBadge status={event.type} />
                  </div>
                  <h3 className="mt-2 font-semibold text-slate-900">{getEventTitle(event)}</h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {new Date(event.startDate).toLocaleDateString(lang)} –{" "}
                    {new Date(event.endDate).toLocaleDateString(lang)} • {event.venue}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Link
                      href={event.status === "PUBLISHED" ? `/events/${event.slug}` : `/admin/events/${event.id}`}
                      className="inline-flex items-center rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {event.status === "PUBLISHED" ? t.openEvent : t.openEventAdmin}
                    </Link>
                    <InterestToggle
                      type="EVENT"
                      itemId={event.id}
                      initiallySaved
                      onSavedChange={(saved) => {
                        if (!saved) setEvents((current) => current.filter((item) => item.id !== event.id));
                      }}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="saved-submissions-heading" className="space-y-4">
          <h2 id="saved-submissions-heading" className="text-lg font-bold text-slate-900">
            {t.submissionsHeading} ({submissions.length})
          </h2>
          {submissions.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
              {t.emptySubmissions}
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {submissions.map((submission) => (
                <article
                  key={submission.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#EBF7F0] px-2 py-0.5 font-mono text-xs font-bold text-[#00662F]">
                      {submission.number}
                    </span>
                    <StatusBadge status={submission.status} />
                  </div>
                  <h3 className="mt-2 font-semibold text-slate-900">{submission.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {submission.event.title} • v{submission.version}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Link
                      href={`/submissions#${submission.id}`}
                      className="inline-flex items-center rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {t.openSubmission}
                    </Link>
                    <InterestToggle
                      type="SUBMISSION"
                      itemId={submission.id}
                      initiallySaved
                      onSavedChange={(saved) => {
                        if (!saved) {
                          setSubmissions((current) =>
                            current.filter((item) => item.id !== submission.id)
                          );
                        }
                      }}
                    />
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
