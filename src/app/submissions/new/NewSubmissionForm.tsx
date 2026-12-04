"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Upload, CheckCircle2 } from "lucide-react";

interface OpenEventOption {
  id: string;
  title: string;
  submissionDeadline: string | null;
  themes: Array<{ id: string; title: string }>;
}

export function NewSubmissionForm({
  events,
  defaultEventId,
  defaultName,
  defaultEmail,
  defaultAffiliation,
  parentSubmission,
}: {
  events: OpenEventOption[];
  defaultEventId: string;
  defaultName: string;
  defaultEmail: string;
  defaultAffiliation: string;
  parentSubmission: {
    id: string;
    eventId: string;
    themeId: string;
    title: string;
    abstract: string;
    keywords: string;
  } | null;
}) {
  const router = useRouter();
  const [eventId, setEventId] = useState(defaultEventId);
  const currentEvent = events.find((e) => e.id === eventId) || events[0];
  const [themeId, setThemeId] = useState(
    parentSubmission?.themeId || currentEvent?.themes[0]?.id || ""
  );
  const [title, setTitle] = useState(parentSubmission?.title || "");
  const [abstract, setAbstract] = useState(parentSubmission?.abstract || "");
  const [keywords, setKeywords] = useState(parentSubmission?.keywords || "");
  const [presentationType, setPresentationType] = useState<"ORAL" | "POSTER">("ORAL");
  const [language, setLanguage] = useState<"FR" | "EN" | "AR">("FR");
  const [authors, setAuthors] = useState([
    { name: defaultName, email: defaultEmail, affiliation: defaultAffiliation, isCorresponding: true },
  ]);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ackNumber, setAckNumber] = useState<string | null>(null);

  if (events.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
        Aucun appel à communications n&apos;est actuellement ouvert.
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("eventId", eventId);
      formData.append("themeId", themeId || currentEvent?.themes[0]?.id || "");
      formData.append("title", title);
      formData.append("abstract", abstract);
      formData.append("keywords", keywords);
      formData.append("presentationType", presentationType);
      formData.append("language", language);
      formData.append("authorsJson", JSON.stringify(authors));
      if (parentSubmission) {
        formData.append("parentSubmissionId", parentSubmission.id);
      }
      if (pdfFile) {
        formData.append("file", pdfFile);
      }

      const res = await fetch("/api/submissions", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de la soumission.");
        return;
      }
      setAckNumber(data.submission.number);
    } catch {
      setError("Erreur réseau.");
    } finally {
      setLoading(false);
    }
  }

  if (ackNumber) {
    return (
      <div className="bg-white rounded-2xl border border-emerald-300 p-8 text-center space-y-4 max-w-xl mx-auto">
        <CheckCircle2 className="w-12 h-12 text-[#00843D] mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">Soumission enregistrée</h2>
        <p className="text-sm text-slate-600">
          Accusé de réception horodaté généré. Votre numéro de soumission unique est :
        </p>
        <p className="inline-block px-4 py-2 rounded-xl bg-[#00843D] text-white font-mono text-lg font-bold">
          {ackNumber}
        </p>
        <div>
          <button
            type="button"
            onClick={() => {
              router.push("/submissions");
              router.refresh();
            }}
            className="mt-2 px-5 py-2.5 rounded-xl bg-[#00843D] text-white text-sm font-semibold hover:bg-[#00662F] cursor-pointer"
          >
            Voir mes soumissions
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5"
    >
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 text-sm text-[#C8252C] font-medium">
          {error}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Manifestation *</label>
          <select
            value={eventId}
            disabled={Boolean(parentSubmission)}
            onChange={(e) => {
              setEventId(e.target.value);
              const ev = events.find((x) => x.id === e.target.value);
              if (ev?.themes[0]) setThemeId(ev.themes[0].id);
            }}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Thématique *</label>
          <select
            value={themeId}
            onChange={(e) => setThemeId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
          >
            {(currentEvent?.themes || []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Titre de la communication *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Vérification formelle de protocoles temps réel"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Type de présentation (RG-05) *</label>
          <select
            value={presentationType}
            onChange={(e) => setPresentationType(e.target.value as "ORAL" | "POSTER")}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="ORAL">Communication orale</option>
            <option value="POSTER">Poster</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Langue *</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as "FR" | "EN" | "AR")}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="FR">Français (FR)</option>
            <option value="EN">Anglais (EN)</option>
            <option value="AR">Arabe (AR)</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <div className="flex items-center justify-between mb-1">
            <label className="block text-sm font-semibold text-slate-800">Résumé (Abstract) — max 300 mots *</label>
            <span className={`text-xs font-semibold ${abstract.trim().split(/\s+/).filter(Boolean).length > 300 ? "text-[#C8252C]" : "text-slate-500"}`}>
              {abstract.trim().split(/\s+/).filter(Boolean).length} / 300 mots
            </span>
          </div>
          <textarea
            rows={4}
            required
            value={abstract}
            onChange={(e) => setAbstract(e.target.value)}
            placeholder="Minimum 20 caractères, maximum 300 mots..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-semibold text-slate-800 mb-1">Mots-clés *</label>
          <input
            type="text"
            required
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            placeholder="Ex: Temps réel, Sûreté, Ordonnancement"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>
      </div>

      {/* Authors + Affiliations */}
      <div className="border-t border-slate-200 pt-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Auteurs &amp; Affiliations</h2>
            <p className="text-xs text-slate-500">
              Utilisés pour détecter les conflits d&apos;intérêts ; strictement masqués aux évaluateurs.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setAuthors((prev) => [
                ...prev,
                { name: "", email: "", affiliation: "", isCorresponding: false },
              ])
            }
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#00843D] hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter un co-auteur
          </button>
        </div>

        {authors.map((a, idx) => (
          <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center">
            <input
              type="text"
              required
              value={a.name}
              onChange={(e) => {
                const next = [...authors];
                next[idx].name = e.target.value;
                setAuthors(next);
              }}
              placeholder="Nom complet"
              className="sm:col-span-4 px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <input
              type="email"
              value={a.email}
              onChange={(e) => {
                const next = [...authors];
                next[idx].email = e.target.value;
                setAuthors(next);
              }}
              placeholder="E-mail"
              className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <input
              type="text"
              required
              value={a.affiliation}
              onChange={(e) => {
                const next = [...authors];
                next[idx].affiliation = e.target.value;
                setAuthors(next);
              }}
              placeholder="Établissement (ex: ESI Alger)"
              className="sm:col-span-4 px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            {authors.length > 1 && (
              <button
                type="button"
                onClick={() => setAuthors((prev) => prev.filter((_, i) => i !== idx))}
                className="sm:col-span-1 p-2 text-[#C8252C] hover:bg-rose-50 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* PDF Upload */}
      <div className="border-t border-slate-200 pt-4">
        <label className="block text-sm font-semibold text-slate-800 mb-1">
          Article complet (PDF ≤ 10 Mo) — optionnel en démo (un PDF anonymisé est généré sinon)
        </label>
        <input
          type="file"
          accept=".pdf,application/pdf"
          onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
          className="block w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#EBF7F0] file:text-[#00843D] hover:file:bg-blue-100"
        />
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white text-sm font-semibold cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          {loading ? "Envoi en cours..." : "Déposer la communication"}
        </button>
      </div>
    </form>
  );
}
