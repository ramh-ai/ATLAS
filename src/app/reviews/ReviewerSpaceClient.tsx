"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, CheckCircle2, Shield, ArrowRight, AlertTriangle } from "lucide-react";

interface BlindAssignment {
  id: string;
  assignedAt: string;
  dueDate: string | null;
  remindedAt: string | null;
  completedAt: string | null;
  event: { id: string; slug: string; title: string };
  submission: {
    id: string;
    number: string;
    title: string;
    abstract: string;
    keywords: string;
    presentationType?: string;
    language?: string;
    version: number;
    theme: { title: string };
    blindPdfUrl: string;
    blindFileName: string;
  };
  review: {
    id: string;
    criteriaScoresJson: {
      originality: number;
      methodology: number;
      relevance: number;
      clarity: number;
    };
    overallScore: number;
    recommendation?: string;
    authorComment: string;
    confidentialComment: string;
    submittedAt: string;
  } | null;
}

export function ReviewerSpaceClient({
  assignments,
  presidentEvents,
}: {
  assignments: BlindAssignment[];
  presidentEvents: Array<{ id: string; slug: string; title: string }>;
}) {
  return (
    <div className="space-y-6">
      {presidentEvents.length > 0 && (
        <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/30 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#A31B21]">
              Vous êtes Président(e) du comité scientifique
            </p>
            <p className="text-xs text-[#C8252C]">
              Accédez au tableau de bord de décision, d&apos;auto-affectation et de gestion des divergences (RG-07).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {presidentEvents.map((ev) => (
              <Link
                key={ev.id}
                href={`/admin/events/${ev.id}/submissions`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C8252C] hover:bg-[#A31B21] text-white text-xs font-semibold"
              >
                Dashboard Président — {ev.title.slice(0, 32)}…
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="p-3.5 rounded-xl bg-[#EBF7F0] border border-[#00843D]/30 flex items-center gap-2.5 text-xs text-[#00662F]">
        <Shield className="w-4 h-4 text-[#00843D] shrink-0" />
        <span>
          <strong>Double-aveugle garanti côté serveur :</strong> aucun nom d&apos;auteur, e-mail,
          affiliation ni nom de fichier d&apos;origine n&apos;est transmis par l&apos;API. PDF servis par URL signée temporaire.
        </span>
      </div>

      {assignments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-600">
          Aucune communication ne vous est assignée pour évaluation actuellement.
        </div>
      ) : (
        <div className="space-y-5">
          {assignments.map((a) => (
            <AssignmentCard key={a.id} assignment={a} />
          ))}
        </div>
      )}
    </div>
  );
}

function AssignmentCard({ assignment }: { assignment: BlindAssignment }) {
  const router = useRouter();
  const [originality, setOriginality] = useState(
    String(assignment.review?.criteriaScoresJson.originality ?? 15)
  );
  const [methodology, setMethodology] = useState(
    String(assignment.review?.criteriaScoresJson.methodology ?? 14)
  );
  const [relevance, setRelevance] = useState(
    String(assignment.review?.criteriaScoresJson.relevance ?? 16)
  );
  const [clarity, setClarity] = useState(
    String(assignment.review?.criteriaScoresJson.clarity ?? 15)
  );
  const [recommendation, setRecommendation] = useState<string>(
    assignment.review?.recommendation ?? "ACCEPT_ORAL"
  );
  const [authorComment, setAuthorComment] = useState(assignment.review?.authorComment ?? "");
  const [confidentialComment, setConfidentialComment] = useState(
    assignment.review?.confidentialComment ?? ""
  );
  const [conflictOpen, setConflictOpen] = useState(false);
  const [conflictReason, setConflictReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const previewScore =
    Math.round(
      (Number(originality) * 0.3 +
        Number(methodology) * 0.3 +
        Number(relevance) * 0.2 +
        Number(clarity) * 0.2) *
        100
    ) / 100;

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSaved(null);
    try {
      const res = await fetch(`/api/reviews/${assignment.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originality: Number(originality),
          methodology: Number(methodology),
          relevance: Number(relevance),
          clarity: Number(clarity),
          recommendation,
          authorComment,
          confidentialComment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'enregistrement.");
        return;
      }
      setSaved(`Grille d'évaluation enregistrée (note pondérée : ${previewScore}/20).`);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function declareConflict(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reviews/${assignment.id}/conflict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: conflictReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Impossible de déclarer le conflit.");
        return;
      }
      setConflictOpen(false);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      data-submission-number={assignment.submission.number}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded bg-[#00843D] text-white font-mono text-xs font-bold">
              {assignment.submission.number}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200">
              {assignment.submission.theme.title}
            </span>
            {assignment.submission.presentationType && (
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                {assignment.submission.presentationType} • {assignment.submission.language || "FR"}
              </span>
            )}
            {assignment.completedAt ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EBF7F0] text-[#00662F]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Évaluée ({assignment.review?.overallScore}/20)
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900">
                À évaluer
                {assignment.dueDate
                  ? ` (avant le ${new Date(assignment.dueDate).toLocaleDateString("fr-FR")})`
                  : ""}
              </span>
            )}
          </div>
          <h2 className="text-lg font-bold text-slate-900">{assignment.submission.title}</h2>
          <p className="text-xs text-slate-500">
            {assignment.event.title} • Mots-clés : {assignment.submission.keywords}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={assignment.submission.blindPdfUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold"
          >
            <FileText className="w-3.5 h-3.5" />
            Télécharger {assignment.submission.blindFileName}
          </a>
          {!assignment.completedAt && (
            <button
              type="button"
              onClick={() => setConflictOpen(!conflictOpen)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#C8252C]/40 text-[#C8252C] text-xs font-semibold hover:bg-[#FDF2F2] cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Conflit d&apos;intérêt
            </button>
          )}
        </div>
      </div>

      {conflictOpen && (
        <form onSubmit={declareConflict} className="p-4 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 space-y-3">
          <p className="text-xs font-bold text-[#A31B21]">
            RG-06 : La déclaration d&apos;un conflit d&apos;intérêt déclenche automatiquement votre remplacement par un autre évaluateur éligible sans intervention humaine.
          </p>
          <input
            type="text"
            required
            value={conflictReason}
            onChange={(e) => setConflictReason(e.target.value)}
            placeholder="Motif du conflit (ex: reconnaissance de travaux d'un collaborateur proche)..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConflictOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-[#C8252C] text-white text-xs font-semibold cursor-pointer"
            >
              Confirmer &amp; Remplacer automatiquement
            </button>
          </div>
        </form>
      )}

      <p className="text-sm text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
        {assignment.submission.abstract}
      </p>

      {error && (
        <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#C8252C]/40 text-xs text-[#C8252C] font-medium">
          {error}
        </div>
      )}
      {saved && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-medium">
          {saved}
        </div>
      )}

      <form onSubmit={submitReview} className="space-y-4 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">Grille pondérée (RG-06)</h3>
          <span className="px-3 py-1 rounded-lg bg-[#EBF7F0] text-[#00662F] text-xs font-bold border border-[#00843D]/30">
            Score global calculé : {Number.isFinite(previewScore) ? previewScore : "—"} / 20
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Originalité (30%) /20</label>
            <input type="number" min="0" max="20" step="0.5" required value={originality} onChange={(e) => setOriginality(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Méthodologie (30%) /20</label>
            <input type="number" min="0" max="20" step="0.5" required value={methodology} onChange={(e) => setMethodology(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Pertinence (20%) /20</label>
            <input type="number" min="0" max="20" step="0.5" required value={relevance} onChange={(e) => setRelevance(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Clarté (20%) /20</label>
            <input type="number" min="0" max="20" step="0.5" required value={clarity} onChange={(e) => setClarity(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Recommandation *</label>
            <select
              value={recommendation}
              onChange={(e) => setRecommendation(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ACCEPT_ORAL">Accepter (Oral)</option>
              <option value="ACCEPT_POSTER">Accepter (Poster)</option>
              <option value="MINOR_REVISION">Révision mineure</option>
              <option value="REJECT">Refuser</option>
            </select>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Commentaire aux auteurs (transmis anonymisé) *
            </label>
            <textarea
              rows={3}
              required
              value={authorComment}
              onChange={(e) => setAuthorComment(e.target.value)}
              placeholder="Points forts, suggestions d'amélioration..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Commentaire confidentiel au comité (jamais transmis à l&apos;auteur)
            </label>
            <textarea
              rows={3}
              value={confidentialComment}
              onChange={(e) => setConfidentialComment(e.target.value)}
              placeholder="Remarques internes au président du comité..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
          >
            {loading ? "Enregistrement..." : "Soumettre l'évaluation"}
          </button>
        </div>
      </form>
    </div>
  );
}
