"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Save, Send } from "lucide-react";

export function NewEventForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [type, setType] = useState("STUDY_DAY");
  const [startDate, setStartDate] = useState("2026-12-22");
  const [endDate, setEndDate] = useState("2026-12-22");
  const [submissionDeadline, setSubmissionDeadline] = useState("2026-12-18");
  const [venue, setVenue] = useState("");
  const [objectives, setObjectives] = useState("");
  const [estimatedBudget, setEstimatedBudget] = useState("350000");
  const [reviewersPerSubmission, setReviewersPerSubmission] = useState("2");
  const [feePresenter, setFeePresenter] = useState("4000");
  const [feeListener, setFeeListener] = useState("2000");
  const [feeStudent, setFeeStudent] = useState("1000");
  const [themes, setThemes] = useState([{ title: "", description: "" }]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dateInvalid = Boolean(startDate && endDate && new Date(endDate) < new Date(startDate));
  const titleTooShort = title.trim().length > 0 && title.trim().length < 4;
  const objectivesTooShort = objectives.trim().length > 0 && objectives.trim().length < 10;

  async function submitForm(action: "draft" | "submit") {
    setError(null);
    if (dateInvalid) {
      setError("La date de fin doit être postérieure ou égale à la date de début.");
      return;
    }
    setLoading(true);
    try {
      const validThemes = themes.filter((t) => t.title.trim().length >= 2);
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          titleEn: titleEn || null,
          type,
          startDate,
          endDate,
          submissionDeadline: submissionDeadline || null,
          venue,
          objectives,
          estimatedBudget: Number(estimatedBudget),
          reviewersPerSubmission: Number(reviewersPerSubmission),
          feePresenter: Number(feePresenter),
          feeListener: Number(feeListener),
          feeStudent: Number(feeStudent),
          themes: validThemes,
          action,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Impossible d'enregistrer la proposition.");
        return;
      }
      router.push(`/admin/events/${data.event.id}`);
      router.refresh();
    } catch {
      setError("Erreur réseau.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitForm("submit");
      }}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6"
    >
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 text-sm text-[#C8252C] font-medium">
          {error}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Intitulé de la manifestation *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Journée d'étude sur la Sécurité des Systèmes Embarqués"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
          {titleTooShort && (
            <p className="text-xs text-[#C8252C] mt-1">Minimum 4 caractères requis.</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Intitulé en anglais (si conférence internationale)
          </label>
          <input
            type="text"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            placeholder="Optional English title"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Type de manifestation *
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="STUDY_DAY">Journée d&apos;étude</option>
            <option value="NATIONAL_CONF">Conférence nationale</option>
            <option value="INTERNATIONAL_CONF">Conférence internationale</option>
            <option value="WORKSHOP">Atelier</option>
            <option value="SEMINAR">Séminaire</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Date de début *</label>
          <input
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Date de fin *</label>
          <input
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
          {dateInvalid && (
            <p className="text-xs text-[#C8252C] mt-1">
              La date de fin doit être postérieure ou égale à la date de début.
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Date limite de soumission (CO01)
          </label>
          <input
            type="date"
            value={submissionDeadline}
            onChange={(e) => setSubmissionDeadline(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Lieu *</label>
          <input
            type="text"
            required
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            placeholder="Ex: Amphi A — Faculté des Sciences"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Budget estimé (DZD) *
          </label>
          <input
            type="number"
            min="0"
            required
            value={estimatedBudget}
            onChange={(e) => setEstimatedBudget(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Évaluateurs par soumission (CO03)
          </label>
          <input
            type="number"
            min="1"
            max="6"
            value={reviewersPerSubmission}
            onChange={(e) => setReviewersPerSubmission(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Objectifs scientifiques &amp; argumentaire *
          </label>
          <textarea
            rows={4}
            required
            value={objectives}
            onChange={(e) => setObjectives(e.target.value)}
            placeholder="Décrivez les objectifs, le public visé et l'impact scientifique..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
          {objectivesTooShort && (
            <p className="text-xs text-[#C8252C] mt-1">Minimum 10 caractères requis.</p>
          )}
        </div>
      </div>

      {/* Registration fees */}
      <div className="border-t border-slate-200 pt-5">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Tarifs d&apos;inscription (DZD)</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Communicant</label>
            <input
              type="number"
              min="0"
              value={feePresenter}
              onChange={(e) => setFeePresenter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Auditeur</label>
            <input
              type="number"
              min="0"
              value={feeListener}
              onChange={(e) => setFeeListener(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Étudiant</label>
            <input
              type="number"
              min="0"
              value={feeStudent}
              onChange={(e) => setFeeStudent(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Themes */}
      <div className="border-t border-slate-200 pt-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Thèmes scientifiques</h2>
          <button
            type="button"
            onClick={() => setThemes((prev) => [...prev, { title: "", description: "" }])}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#00843D] hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter un thème
          </button>
        </div>

        {themes.map((th, idx) => (
          <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center">
            <input
              type="text"
              value={th.title}
              onChange={(e) => {
                const next = [...themes];
                next[idx].title = e.target.value;
                setThemes(next);
              }}
              placeholder={`Thème ${idx + 1} (ex: Systèmes embarqués)`}
              className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              value={th.description}
              onChange={(e) => {
                const next = [...themes];
                next[idx].description = e.target.value;
                setThemes(next);
              }}
              placeholder="Description courte (optionnel)"
              className="sm:col-span-6 px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            {themes.length > 1 && (
              <button
                type="button"
                aria-label="Supprimer le thème"
                onClick={() => setThemes((prev) => prev.filter((_, i) => i !== idx))}
                className="sm:col-span-1 p-2 text-[#C8252C] hover:bg-rose-50 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="border-t border-slate-200 pt-5 flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          disabled={loading}
          onClick={() => submitForm("draft")}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          Enregistrer en brouillon
        </button>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white text-sm font-semibold cursor-pointer"
        >
          <Send className="w-4 h-4" />
          Soumettre pour validation N2
        </button>
      </div>
    </form>
  );
}
