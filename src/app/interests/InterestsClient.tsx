"use client";

import React, { useEffect, useState } from "react";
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

interface RecommendationCatalog {
  faculties: Array<{
    id: string;
    code: string;
    name: string;
    departments: Array<{ id: string; name: string; facultyId: string }>;
    laboratories: Array<{ id: string; name: string; facultyId: string; departmentId: string | null }>;
  }>;
  eventTypes: Array<{ value: string; label: string }>;
  preferences: {
    facultyIds: string[];
    eventTypes: string[];
    departmentIds: string[];
    laboratoryIds: string[];
    topics: string[];
  };
}

interface SearchablePreferenceSelectProps {
  label: string;
  options: Array<{ id: string; label: string }>;
  selected: string[];
  onChange: (selected: string[]) => void;
}

function SearchablePreferenceSelect({ label, options, selected, onChange }: SearchablePreferenceSelectProps) {
  const [query, setQuery] = useState("");
  const filteredOptions = options.filter((option) => option.label.toLocaleLowerCase().includes(query.toLocaleLowerCase()));

  return (
    <details className="rounded-lg border border-slate-200 bg-white">
      <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-slate-800">
        {label} <span className="text-slate-500">({selected.length})</span>
      </summary>
      <div className="border-t border-slate-200 p-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Rechercher — ${label.toLocaleLowerCase()}`}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          aria-label={`Rechercher ${label.toLocaleLowerCase()}`}
        />
        <div className="mt-2 max-h-48 space-y-1 overflow-y-auto">
          {filteredOptions.map((option) => (
            <label key={option.id} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-50">
              <input
                type="checkbox"
                checked={selected.includes(option.id)}
                onChange={(event) => onChange(
                  event.target.checked
                    ? [...selected, option.id]
                    : selected.filter((id) => id !== option.id)
                )}
              />
              <span>{option.label}</span>
            </label>
          ))}
          {filteredOptions.length === 0 && <p className="px-2 py-2 text-xs text-slate-500">Aucun résultat.</p>}
        </div>
      </div>
    </details>
  );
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
  const [personalProfile, setPersonalProfile] = useState<{
    preferredLanguages: string[] | null;
    preferredFormats: string[] | null;
    interestNotificationsEnabled: boolean;
    emailNotificationsEnabled: boolean;
  } | null>(null);
  const [userInterests, setUserInterests] = useState<Array<{ id: string; topic: string; alertsEnabled: boolean }>>([]);
  const [savedSearches, setSavedSearches] = useState<Array<{ id: string; query: string; alertsEnabled: boolean }>>([]);
  const [newInterest, setNewInterest] = useState("");
  const [recommendationCatalog, setRecommendationCatalog] = useState<RecommendationCatalog | null>(null);
  const [savingRecommendations, setSavingRecommendations] = useState(false);
  const [recommendationMessage, setRecommendationMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/profile/discovery")
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!data) return;
        setPersonalProfile(data.profile);
        setUserInterests(data.interests);
        setSavedSearches(data.searches);
      })
      .catch(() => {});
    fetch("/api/recommendations/preferences")
      .then((response) => response.ok ? response.json() : null)
      .then((data: RecommendationCatalog | null) => {
        if (data) setRecommendationCatalog(data);
      })
      .catch(() => {});
  }, []);

  function updateRecommendationSelection<K extends keyof RecommendationCatalog["preferences"]>(
    key: K,
    value: RecommendationCatalog["preferences"][K]
  ) {
    setRecommendationCatalog((current) => current
      ? { ...current, preferences: { ...current.preferences, [key]: value } }
      : current);
  }

  async function saveRecommendationPreferences() {
    if (!recommendationCatalog) return;
    setSavingRecommendations(true);
    setRecommendationMessage(null);
    try {
      const response = await fetch("/api/recommendations/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facultyIds: recommendationCatalog.preferences.facultyIds,
          eventTypes: recommendationCatalog.preferences.eventTypes,
          departmentIds: recommendationCatalog.preferences.departmentIds,
          laboratoryIds: recommendationCatalog.preferences.laboratoryIds,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setRecommendationMessage(data.error || "Impossible d’enregistrer les préférences.");
        return;
      }
      setRecommendationMessage("Préférences enregistrées.");
    } catch {
      setRecommendationMessage("Impossible d’enregistrer les préférences. Réessayez.");
    } finally {
      setSavingRecommendations(false);
    }
  }

  async function addInterest() {
    if (newInterest.trim().length < 2) return;
    const response = await fetch("/api/profile/interests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: newInterest.trim(), alertsEnabled: true }),
    });
    if (response.ok) {
      const data = await response.json();
      setUserInterests((current) => [data.interest, ...current.filter((item) => item.id !== data.interest.id)]);
      setNewInterest("");
    }
  }

  async function removeInterest(id: string) {
    await fetch("/api/profile/interests", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setUserInterests((current) => current.filter((item) => item.id !== id));
  }

  async function removeSearch(id: string) {
    await fetch("/api/saved-searches", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setSavedSearches((current) => current.filter((item) => item.id !== id));
  }

  async function updatePreferences(patch: Record<string, boolean | string[]>) {
    const response = await fetch("/api/profile/discovery", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (response.ok) {
      const data = await response.json();
      setPersonalProfile(data.profile);
    }
  }

  function getEventTitle(event: SavedEvent) {
    if (lang === "en" && event.titleEn) return event.titleEn;
    if (lang === "ar" && event.titleAr) return event.titleAr;
    return event.title;
  }

  return (
    <AppShell user={user} title={t.title} subtitle={t.subtitle}>
      <div className="space-y-8">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">Préférences de recommandation</h2>
            <p className="mt-1 text-sm text-slate-600">Choisissez les facultés, types de manifestations, départements, laboratoires et sujets qui vous intéressent.</p>
          </div>
          {!recommendationCatalog ? (
            <p className="text-sm text-slate-500">Chargement des préférences…</p>
          ) : (
            <div className="space-y-5">
              <div>
                <h3 className="mb-2 text-sm font-bold text-slate-800">Facultés</h3>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {recommendationCatalog.faculties.map((faculty) => (
                    <label key={faculty.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm">
                      <input
                        type="checkbox"
                        checked={recommendationCatalog.preferences.facultyIds.includes(faculty.id)}
                        onChange={(event) => updateRecommendationSelection(
                          "facultyIds",
                          event.target.checked
                            ? [...recommendationCatalog.preferences.facultyIds, faculty.id]
                            : recommendationCatalog.preferences.facultyIds.filter((id) => id !== faculty.id)
                        )}
                      />
                      <span>{faculty.name}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-bold text-slate-800">Types de manifestations</h3>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {recommendationCatalog.eventTypes.map((type) => (
                    <label key={type.value} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm">
                      <input
                        type="checkbox"
                        checked={recommendationCatalog.preferences.eventTypes.includes(type.value)}
                        onChange={(event) => updateRecommendationSelection(
                          "eventTypes",
                          event.target.checked
                            ? [...recommendationCatalog.preferences.eventTypes, type.value]
                            : recommendationCatalog.preferences.eventTypes.filter((value) => value !== type.value)
                        )}
                      />
                      <span>{type.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <SearchablePreferenceSelect
                  label="Départements"
                  options={recommendationCatalog.faculties.flatMap((faculty) =>
                    faculty.departments.map((department) => ({
                      id: department.id,
                      label: `${department.name} — ${faculty.name}`,
                    }))
                  )}
                  selected={recommendationCatalog.preferences.departmentIds}
                  onChange={(selected) => updateRecommendationSelection("departmentIds", selected)}
                />
                <SearchablePreferenceSelect
                  label="Laboratoires"
                  options={recommendationCatalog.faculties.flatMap((faculty) =>
                    faculty.laboratories.map((laboratory) => ({
                      id: laboratory.id,
                      label: `${laboratory.name} — ${faculty.name}`,
                    }))
                  )}
                  selected={recommendationCatalog.preferences.laboratoryIds}
                  onChange={(selected) => updateRecommendationSelection("laboratoryIds", selected)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={saveRecommendationPreferences}
                  disabled={savingRecommendations}
                  className="rounded-lg bg-[#00843D] px-4 py-2 text-sm font-bold text-white hover:bg-[#00662F] disabled:opacity-60"
                >
                  {savingRecommendations ? "Enregistrement…" : "Enregistrer les préférences"}
                </button>
                {recommendationMessage && <p role="status" className="text-sm text-slate-600">{recommendationMessage}</p>}
              </div>
            </div>
          )}

          <div className="mt-6 border-t border-slate-200 pt-5">
          <h2 className="text-lg font-bold text-slate-900">Mes centres d&apos;intérêt / Scientific interests</h2>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              value={newInterest}
              onChange={(event) => setNewInterest(event.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Artificial Intelligence, Cybersecurity..."
            />
            <button type="button" onClick={addInterest} className="rounded-lg bg-[#00843D] px-4 py-2 text-sm font-bold text-white">
              Ajouter
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {userInterests.map((interest) => (
              <span key={interest.id} className="inline-flex items-center gap-2 rounded-full bg-[#EBF7F0] px-3 py-1.5 text-xs font-bold text-[#00662F]">
                {interest.topic}
                <button type="button" onClick={() => removeInterest(interest.id)} aria-label={`Retirer ${interest.topic}`} className="text-[#C8252C]">×</button>
              </span>
            ))}
            {userInterests.length === 0 && <p className="text-sm text-slate-500">Aucun centre d&apos;intérêt enregistré.</p>}
          </div>

          {personalProfile && (
            <div className="mt-5 grid gap-3 border-t border-slate-200 pt-4 md:grid-cols-2">
              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm">
                Notifications selon mes intérêts
                <input type="checkbox" checked={personalProfile.interestNotificationsEnabled} onChange={(event) => updatePreferences({ interestNotificationsEnabled: event.target.checked })} />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm">
                Notifications par e-mail
                <input type="checkbox" checked={personalProfile.emailNotificationsEnabled} onChange={(event) => updatePreferences({ emailNotificationsEnabled: event.target.checked })} />
              </label>
            </div>
          )}

          {savedSearches.length > 0 && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-bold text-slate-900">Recherches avec alertes</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {savedSearches.map((search) => (
                  <span key={search.id} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs">
                    “{search.query}”
                    <button type="button" onClick={() => removeSearch(search.id)} className="font-bold text-[#C8252C]" aria-label={`Supprimer ${search.query}`}>×</button>
                  </span>
                ))}
              </div>
            </div>
          )}
          </div>
        </section>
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
