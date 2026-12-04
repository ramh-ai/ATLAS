import React from "react";

const STATUS_MAP: Record<string, { label: string; classes: string }> = {
  // Event statuses
  DRAFT: { label: "Brouillon", classes: "bg-white text-slate-800 border-slate-300" },
  SUBMITTED: { label: "Soumis (attente N2)", classes: "bg-[#FDF2F2] text-[#A31B21] border-[#C8252C]/40" },
  N2_APPROVED: { label: "Validé N2 (attente N3)", classes: "bg-[#EBF7F0] text-[#00662F] border-[#00843D]/40" },
  N2_REFUSED: { label: "Refusé N2", classes: "bg-[#C8252C] text-white border-[#C8252C]" },
  N3_APPROVED: { label: "Validé N3", classes: "bg-[#00843D] text-white border-[#00843D]" },
  N3_REFUSED: { label: "Refusé N3", classes: "bg-[#C8252C] text-white border-[#C8252C]" },
  PUBLISHED: { label: "Publiée", classes: "bg-[#00843D] text-white border-[#00843D]" },
  CLOSED: { label: "Clôturée", classes: "bg-slate-200 text-slate-800 border-slate-400" },

  // Submission statuses
  UNDER_REVIEW: { label: "En évaluation", classes: "bg-[#FDF2F2] text-[#A31B21] border-[#C8252C]/40" },
  ACCEPTED: { label: "Acceptée", classes: "bg-[#00843D] text-white border-[#00843D]" },
  REJECTED: { label: "Rejetée", classes: "bg-[#C8252C] text-white border-[#C8252C]" },
  MINOR_REVISION: { label: "Révision mineure", classes: "bg-[#FDF2F2] text-[#C8252C] border-[#C8252C]" },

  // Payment statuses
  PENDING: { label: "En attente de paiement", classes: "bg-[#FDF2F2] text-[#A31B21] border-[#C8252C]/40" },
  PAID: { label: "Payée", classes: "bg-[#00843D] text-white border-[#00843D]" },
  FAILED: { label: "Paiement échoué", classes: "bg-[#C8252C] text-white border-[#C8252C]" },

  // Event types
  NATIONAL_CONF: { label: "Conférence nationale", classes: "bg-[#EBF7F0] text-[#00662F] border-[#00843D]/30" },
  INTERNATIONAL_CONF: { label: "Conférence internationale", classes: "bg-[#FDF2F2] text-[#A31B21] border-[#C8252C]/30" },
  STUDY_DAY: { label: "Journée d'étude", classes: "bg-[#EBF7F0] text-[#00843D] border-[#00843D]/40" },
  WORKSHOP: { label: "Atelier", classes: "bg-white text-[#C8252C] border-[#C8252C]/40" },
  SEMINAR: { label: "Séminaire", classes: "bg-white text-slate-800 border-slate-300" },

  // Registration categories
  PRESENTER: { label: "Communicant", classes: "bg-[#C8252C] text-white border-[#C8252C]" },
  LISTENER: { label: "Auditeur", classes: "bg-white text-slate-800 border-slate-300" },
  STUDENT: { label: "Étudiant", classes: "bg-[#00843D] text-white border-[#00843D]" },
};

export function StatusBadge({ status, customLabel }: { status: string; customLabel?: string }) {
  const item = STATUS_MAP[status] ?? {
    label: status,
    classes: "bg-white text-slate-800 border-slate-300",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${item.classes}`}
    >
      {customLabel ?? item.label}
    </span>
  );
}
