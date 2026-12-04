import React from "react";

const STATUS_MAP: Record<string, { label: string; classes: string }> = {
  // Event statuses
  DRAFT: { label: "Brouillon", classes: "bg-slate-100 text-slate-800 border-slate-300" },
  SUBMITTED: { label: "Soumis (attente N2)", classes: "bg-amber-100 text-amber-900 border-amber-300" },
  N2_APPROVED: { label: "Validé N2 (attente N3)", classes: "bg-sky-100 text-sky-900 border-sky-300" },
  N2_REFUSED: { label: "Refusé N2", classes: "bg-rose-100 text-rose-900 border-rose-300" },
  N3_APPROVED: { label: "Validé N3", classes: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  N3_REFUSED: { label: "Refusé N3", classes: "bg-rose-100 text-rose-900 border-rose-300" },
  PUBLISHED: { label: "Publiée", classes: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  CLOSED: { label: "Clôturée", classes: "bg-slate-200 text-slate-800 border-slate-400" },

  // Submission statuses
  UNDER_REVIEW: { label: "En évaluation", classes: "bg-indigo-100 text-indigo-900 border-indigo-300" },
  ACCEPTED: { label: "Acceptée", classes: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  REJECTED: { label: "Rejetée", classes: "bg-rose-100 text-rose-900 border-rose-300" },
  MINOR_REVISION: { label: "Révision mineure", classes: "bg-amber-100 text-amber-900 border-amber-300" },

  // Payment statuses
  PENDING: { label: "En attente de paiement", classes: "bg-amber-100 text-amber-900 border-amber-300" },
  PAID: { label: "Payée", classes: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  FAILED: { label: "Paiement échoué", classes: "bg-rose-100 text-rose-900 border-rose-300" },

  // Event types
  NATIONAL_CONF: { label: "Conférence nationale", classes: "bg-blue-100 text-blue-900 border-blue-300" },
  INTERNATIONAL_CONF: { label: "Conférence internationale", classes: "bg-violet-100 text-violet-900 border-violet-300" },
  STUDY_DAY: { label: "Journée d'étude", classes: "bg-teal-100 text-teal-900 border-teal-300" },
  WORKSHOP: { label: "Atelier", classes: "bg-cyan-100 text-cyan-900 border-cyan-300" },
  SEMINAR: { label: "Séminaire", classes: "bg-slate-100 text-slate-800 border-slate-300" },

  // Registration categories
  PRESENTER: { label: "Communicant", classes: "bg-indigo-100 text-indigo-900 border-indigo-300" },
  LISTENER: { label: "Auditeur", classes: "bg-slate-100 text-slate-800 border-slate-300" },
  STUDENT: { label: "Étudiant", classes: "bg-teal-100 text-teal-900 border-teal-300" },
};

export function StatusBadge({ status, customLabel }: { status: string; customLabel?: string }) {
  const item = STATUS_MAP[status] ?? {
    label: status,
    classes: "bg-slate-100 text-slate-800 border-slate-300",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${item.classes}`}
    >
      {customLabel ?? item.label}
    </span>
  );
}
