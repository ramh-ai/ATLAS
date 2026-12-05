"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AppShell, type ShellUser } from "@/components/AppShell";
import { InterestToggle } from "@/components/InterestToggle";
import { useLanguage } from "@/components/LanguageProvider";
import { getEventImageSrc } from "@/lib/event-image-library";
import { Bell, Search, SlidersHorizontal, Sparkles, TrendingUp, CalendarDays, MapPin } from "lucide-react";

interface EventItem {
  id: string;
  slug: string;
  title: string;
  titleEn: string | null;
  titleAr: string | null;
  type: string;
  format: string;
  imageKey: string | null;
  startDate: string;
  endDate: string;
  venue: string;
  scientificDomain: string | null;
  callOpen: boolean;
  themes: Array<{ title: string; titleEn: string | null; titleAr: string | null }>;
  faculty: { name: string; code: string } | null;
  score: number;
  matchReasons: string[];
  _count: { registrations: number; submissions: number };
}

export function ExploreClient({
  user,
  initialEvents,
  savedEventIds,
}: {
  user: ShellUser;
  initialEvents: EventItem[];
  savedEventIds: string[];
}) {
  const { lang } = useLanguage();
  const [events, setEvents] = useState(initialEvents);
  const [search, setSearch] = useState("");
  const [domain, setDomain] = useState("");
  const [type, setType] = useState("");
  const [format, setFormat] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [availability, setAvailability] = useState("");
  const [sort, setSort] = useState("relevant");
  const [savedSearchMessage, setSavedSearchMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function load(nextSearch = search) {
    setLoading(true);
    const params = new URLSearchParams();
    if (nextSearch) params.set("search", nextSearch);
    if (domain) params.set("domain", domain);
    if (type) params.set("type", type);
    if (format) params.set("format", format);
    if (dateFilter) params.set("date", dateFilter);
    if (availability) params.set("availability", availability);
    if (sort) params.set("sort", sort);
    try {
      const response = await fetch(`/api/discovery?${params.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setEvents(data.events);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (search.length === 0 || search.length >= 2) load(search);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [domain, type, format, dateFilter, availability, sort]);

  async function saveSearch() {
    if (search.trim().length < 2) {
      setSavedSearchMessage(lang === "ar" ? "اكتب بحثاً أولاً" : lang === "en" ? "Enter a search first" : "Saisissez une recherche");
      return;
    }
    const response = await fetch("/api/saved-searches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: search.trim(),
        filters: { domain, type, format, dateFilter, availability },
        alertsEnabled: true,
      }),
    });
    setSavedSearchMessage(response.ok
      ? (lang === "ar" ? "تم حفظ البحث والتنبيهات" : lang === "en" ? "Search and alerts saved" : "Recherche et alertes enregistrées")
      : "Impossible d'enregistrer la recherche");
  }

  const activeFilters = useMemo(
    () => [
      domain && `Domaine: ${domain}`,
      type && `Type: ${type}`,
      format && `Format: ${format}`,
      dateFilter && `Date: ${dateFilter}`,
      availability && `Disponibilité: ${availability}`,
    ].filter(Boolean) as string[],
    [domain, type, format, dateFilter, availability]
  );

  function clearFilters() {
    setDomain("");
    setType("");
    setFormat("");
    setDateFilter("");
    setAvailability("");
  }

  function titleFor(event: EventItem) {
    if (lang === "en" && event.titleEn) return event.titleEn;
    if (lang === "ar" && event.titleAr) return event.titleAr;
    return event.title;
  }

  const recommended = events.filter((event) => event.score > 0);
  const trending = [...events].sort((a, b) => b._count.registrations - a._count.registrations).slice(0, 6);
  const upcoming = [...events].sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()).slice(0, 6);

  function renderEventGrid(items: EventItem[]) {
    if (items.length === 0) {
      return <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Aucune manifestation ne correspond aux filtres.</div>;
    }
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((event) => {
          const imageSrc = getEventImageSrc(event.id, event.imageKey);
          return (
          <article key={event.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
            <div className="relative h-32 overflow-hidden bg-slate-100">
              {imageSrc && (
                <Image
                  src={imageSrc}
                  alt=""
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                  className="object-cover"
                />
              )}
            </div>
            <div className="p-4">
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-[#EBF7F0] px-2.5 py-1 text-[11px] font-bold text-[#00662F]">{event.scientificDomain || event.type}</span>
                {event.callOpen && <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">Appel ouvert</span>}
                {event.matchReasons.length > 0 && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700"><Sparkles className="mr-1 inline h-3 w-3" />{event.matchReasons.slice(0, 2).join(", ")}</span>}
              </div>
              <h3 className="mt-3 text-base font-extrabold text-slate-900">{titleFor(event)}</h3>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600"><CalendarDays className="h-3.5 w-3.5" />{new Date(event.startDate).toLocaleDateString(lang)} – {new Date(event.endDate).toLocaleDateString(lang)}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5" />{event.faculty?.name || event.venue}</p>
              <div className="mt-4 flex items-center justify-between gap-2">
                <Link href={`/events/${event.slug}`} className="rounded-lg bg-[#00843D] px-3 py-2 text-xs font-bold text-white">Découvrir</Link>
                <InterestToggle type="EVENT" itemId={event.id} initiallySaved={savedEventIds.includes(event.id)} />
              </div>
            </div>
          </article>
          );
        })}
      </div>
    );
  }

  return (
    <AppShell user={user} title="Explore Events / Découvrir les manifestations" subtitle="Découvrez les opportunités scientifiques adaptées à vos centres d’intérêt">
      <div className="space-y-6">
        <section className="sticky top-0 z-20 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm backdrop-blur">
          <div className="flex flex-col gap-3 xl:flex-row">
            <label className="relative flex-1">
              <Search className="absolute start-3 top-3 h-4 w-4 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load(search)} className="w-full rounded-xl border border-slate-300 py-2.5 pe-3 ps-9 text-sm" placeholder="AI, cybersecurity, data science..." />
            </label>
            <button type="button" onClick={() => load(search)} className="rounded-xl bg-[#00843D] px-5 py-2.5 text-sm font-bold text-white">{loading ? "Recherche…" : "Rechercher"}</button>
            <button type="button" onClick={saveSearch} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold"><Bell className="h-4 w-4" />Alerter</button>
          </div>
          {savedSearchMessage && <p className="mt-2 text-xs font-semibold text-[#00662F]">{savedSearchMessage}</p>}
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            <select value={domain} onChange={(e) => setDomain(e.target.value)} className="discovery-select"><option value="">Domaine scientifique</option>{["Computer Science","Artificial Intelligence","Cybersecurity","Medicine","Engineering","Mathematics","Economics","Biology","Data Science"].map((item) => <option key={item}>{item}</option>)}</select>
            <select value={type} onChange={(e) => setType(e.target.value)} className="discovery-select"><option value="">Type</option>{["INTERNATIONAL_CONF","NATIONAL_CONF","INTERNATIONAL_COLLOQUIUM","NATIONAL_COLLOQUIUM","THEMATIC_SCHOOL","STUDY_DAY","SEMINAR","WORKSHOP","DOCTORAL_DAY","ROUND_TABLE"].map((item) => <option key={item} value={item}>{item}</option>)}</select>
            <select value={format} onChange={(e) => setFormat(e.target.value)} className="discovery-select"><option value="">Format</option><option value="IN_PERSON">Présentiel</option><option value="HYBRID">Hybride</option><option value="ONLINE">En ligne</option></select>
            <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="discovery-select"><option value="">Date</option><option value="upcoming">À venir</option><option value="week">Cette semaine</option><option value="month">Ce mois</option></select>
            <select value={availability} onChange={(e) => setAvailability(e.target.value)} className="discovery-select"><option value="">Disponibilité</option><option value="registration">Inscriptions ouvertes</option><option value="papers">Appels à communications</option><option value="closed">Fermé</option></select>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="discovery-select"><option value="relevant">Plus pertinent</option><option value="newest">Plus récent</option><option value="upcoming">À venir</option><option value="popular">Plus populaire</option></select>
          </div>
          {activeFilters.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {activeFilters.map((filter) => <span key={filter} className="rounded-full border border-[#00843D]/30 bg-[#EBF7F0] px-3 py-1 text-xs font-semibold text-[#00662F]">{filter}</span>)}
              <button type="button" onClick={clearFilters} className="text-xs font-bold text-[#C8252C]">Effacer tout</button>
            </div>
          )}
        </section>

        {recommended.length > 0 && <Section title="Recommended for You / Recommandé pour vous" icon={<Sparkles />}>{renderEventGrid(recommended.slice(0, 6))}</Section>}
        <Section title="Trending Scientific Events" icon={<TrendingUp />}>{renderEventGrid(trending)}</Section>
        <Section title="Upcoming Events" icon={<CalendarDays />}>{renderEventGrid(upcoming)}</Section>
        <Section title="Continue Exploring" icon={<SlidersHorizontal />}>{renderEventGrid(events)}</Section>
      </div>
      <style jsx global>{`.discovery-select{min-width:170px;border:1px solid #cbd5e1;border-radius:.75rem;padding:.55rem .7rem;font-size:.8rem;background:white}`}</style>
    </AppShell>
  );
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return <section><h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold text-slate-900">{icon}{title}</h2>{children}</section>;
}
