"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { StatusBadge } from "@/components/StatusBadge";
import { Shuffle, BellRing, Check, X, RotateCcw, AlertTriangle } from "lucide-react";
import { detectReviewDivergence } from "@/lib/double-blind";

interface SubmissionAdminItem {
  id: string;
  number: string;
  title: string;
  version: number;
  status: string;
  decisionComment: string | null;
  theme: { title: string };
  assignments: Array<{
    id: string;
    completedAt: string | null;
    remindedAt: string | null;
    reviewerMember: { id: string; name: string; affiliation: string };
    review: {
      overallScore: number;
      recommendation?: string;
      authorComment: string;
      confidentialComment: string | null;
    } | null;
  }>;
}

export function PresidentDashboardClient({
  eventId,
  reviewersPerSubmission,
  submissions,
  canDecide,
}: {
  eventId: string;
  reviewersPerSubmission: number;
  submissions: SubmissionAdminItem[];
  canDecide: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});

  async function autoAssign() {
    setLoading(true);
    setBanner(null);
    setError(null);
    try {
      const res = await fetch(`/api/events/${eventId}/auto-assign`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) setError(data.error);
      else {
        setBanner(
          `Auto-affectation terminée : ${data.createdAssignments} nouvelle(s) affectation(s) créée(s) sans conflit d'affiliation.${
            data.warnings?.length ? ` Avertissements : ${data.warnings.join(" | ")}` : ""
          }`
        );
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function remindLate() {
    setLoading(true);
    setBanner(null);
    setError(null);
    try {
      const res = await fetch(`/api/events/${eventId}/remind-reviewers`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) setError(data.error);
      else {
        setBanner(`${data.remindedCount} relance(s) envoyée(s) par e-mail et notification.`);
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function makeDecision(
    subId: string,
    decision: "ACCEPTED" | "ACCEPTED_ORAL" | "ACCEPTED_POSTER" | "REJECTED" | "MINOR_REVISION"
  ) {
    setLoading(true);
    setBanner(null);
    setError(null);
    try {
      const decisionComment =
        comments[subId]?.trim() ||
        (decision.startsWith("ACCEPTED")
          ? "Communication acceptée par le comité scientifique."
          : decision === "MINOR_REVISION"
            ? "Révision mineure demandée suite aux évaluations."
            : "Communication non retenue.");

      const res = await fetch(`/api/submissions/${subId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, decisionComment }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error);
      else {
        setBanner("Décision enregistrée et rapport anonymisé envoyé à l'auteur (CO07).");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function issueCommCert(subId: string) {
    setLoading(true);
    setBanner(null);
    setError(null);
    try {
      const res = await fetch("/api/certificates/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ certificateType: "CERT_COMMUNICATION", submissionId: subId }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error);
      else setBanner(`Attestation de communication délivrée : ${data.document.verificationCode}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {canDecide && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Configuration : <strong>{reviewersPerSubmission}</strong> évaluateurs par soumission •{" "}
            <strong>{submissions.length}</strong> soumission(s)
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={autoAssign}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Auto-affecter les évaluateurs (CO03)
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={remindLate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-[#C8252C] text-white text-xs font-semibold cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              Relancer les retardataires (CO06)
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 text-sm text-[#C8252C] font-medium">
          {error}
        </div>
      )}
      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 font-medium">
          {banner}
        </div>
      )}

      {submissions.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-600">
          Aucune communication déposée pour cette manifestation.
        </div>
      ) : (
        <div className="space-y-4">
          {submissions.map((sub) => {
            const reviews = sub.assignments
              .map((a) => a.review)
              .filter((r): r is NonNullable<typeof r> => Boolean(r));
            const scores = reviews.map((r) => r.overallScore);
            const divergence = detectReviewDivergence(reviews);
            const avg =
              scores.length > 0
                ? (scores.reduce((acc, v) => acc + v, 0) / scores.length).toFixed(2)
                : "—";

            return (
              <div
                key={sub.id}
                data-submission-number={sub.number}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#00843D] text-white font-mono text-xs font-bold">
                        {sub.number}
                      </span>
                      <StatusBadge status={sub.status} />
                      <span className="text-xs text-slate-600">{sub.theme.title}</span>
                      {divergence.hasDivergence && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Divergence ({divergence.scoreSpread} pts)
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-bold text-slate-900 mt-1.5">{sub.title}</h2>
                    {divergence.hasDivergence && divergence.reason && (
                      <p className="text-xs text-amber-900 mt-1">{divergence.reason}</p>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-slate-500">
                      Avancement : {scores.length}/{sub.assignments.length} éval.
                    </p>
                    <p className="text-lg font-extrabold text-[#00662F]">
                      Moyenne : {avg} {avg !== "—" && "/ 20"}
                    </p>
                  </div>
                </div>

                {/* Assigned Reviewers Progress */}
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {sub.assignments.length === 0 ? (
                    <p className="text-slate-500 italic">Aucun évaluateur affecté pour l&apos;instant.</p>
                  ) : (
                    sub.assignments.map((a) => (
                      <div key={a.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="flex items-center justify-between font-semibold text-slate-900">
                          <span>
                            {a.reviewerMember.name} ({a.reviewerMember.affiliation})
                          </span>
                          {a.review ? (
                            <span className="text-[#00662F]">{a.review.overallScore}/20</span>
                          ) : (
                            <span className="text-[#C8252C]">En attente</span>
                          )}
                        </div>
                        {a.review && (
                          <p className="text-slate-600 mt-1 line-clamp-2">{a.review.authorComment}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {canDecide && (
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={comments[sub.id] ?? sub.decisionComment ?? ""}
                      onChange={(e) =>
                        setComments((prev) => ({ ...prev, [sub.id]: e.target.value }))
                      }
                      placeholder="Commentaire de décision (optionnel)..."
                      className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => makeDecision(sub.id, "ACCEPTED_ORAL")}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accepter (Oral)
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => makeDecision(sub.id, "ACCEPTED_POSTER")}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#00662F] hover:bg-[#005025] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accepter (Poster)
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => makeDecision(sub.id, "MINOR_REVISION")}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-700 hover:bg-[#C8252C] text-white text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Révision mineure
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => makeDecision(sub.id, "REJECTED")}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#C8252C] hover:bg-[#A31B21] text-white text-xs font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Rejeter
                    </button>
                    {["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"].includes(sub.status) && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => issueCommCert(sub.id)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#00843D] text-[#00662F] text-xs font-semibold hover:bg-[#EBF7F0] cursor-pointer"
                      >
                        Attestation com.
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
