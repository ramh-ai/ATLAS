import React from "react";

const STATUS_MAP: Record<string, { label: string; classes: string }> = {
  // Event statuses
  DRAFT: { label: "Brouillon", classes: "bg-white text-slate-800 border-slate-300" },
  SUBMITTED: { label: "Soumis (en validation)", classes: "bg-[#FDF2F2] text-[#A31B21] border-[#C8252C]/40" },
  N1_APPROVED: { label: "Validé N1/N4 (attente N2)", classes: "bg-[#EBF7F0] text-[#00662F] border-[#00843D]/40" },
  N1_REFUSED: { label: "Refusé N1/N4", classes: "bg-[#C8252C] text-white border-[#C8252C]" },
  N2_APPROVED: { label: "Validé N2 (attente N3)", classes: "bg-[#EBF7F0] text-[#00662F] border-[#00843D]/40" },
  N2_REFUSED: { label: "Refusé N2", classes: "bg-[#C8252C] text-white border-[#C8252C]" },
  N3_APPROVED: { label: "Validé N3", classes: "bg-[#00843D] text-white border-[#00843D]" },
  N3_REFUSED: { label: "Refusé N3", classes: "bg-[#C8252C] text-white border-[#C8252C]" },
  PUBLISHED: { label: "Publiée", classes: "bg-[#00843D] text-white border-[#00843D]" },
  CLOSED: { label: "Clôturée", classes: "bg-slate-200 text-slate-800 border-slate-400" },

  // Submission statuses
  UNDER_REVIEW: { label: "En évaluation", classes: "bg-[#FDF2F2] text-[#A31B21] border-[#C8252C]/40" },
  ACCEPTED: { label: "Acceptée", classes: "bg-[#00843D] text-white border-[#00843D]" },
  ACCEPTED_ORAL: { label: "Acceptée (Oral)", classes: "bg-[#00843D] text-white border-[#00843D]" },
  ACCEPTED_POSTER: { label: "Acceptée (Poster)", classes: "bg-[#00662F] text-white border-[#00662F]" },
  REJECTED: { label: "Rejetée", classes: "bg-[#C8252C] text-white border-[#C8252C]" },
  MINOR_REVISION: { label: "Révision mineure", classes: "bg-[#FDF2F2] text-[#C8252C] border-[#C8252C]" },
  WITHDRAWN_UNPAID: { label: "Retirée (RG-08)", classes: "bg-slate-800 text-white border-slate-900" },

  // Payment statuses
  PENDING: { label: "En attente de paiement", classes: "bg-[#FDF2F2] text-[#A31B21] border-[#C8252C]/40" },
  PAID: { label: "Payée", classes: "bg-[#00843D] text-white border-[#00843D]" },
  FAILED: { label: "Paiement échoué", classes: "bg-[#C8252C] text-white border-[#C8252C]" },

  // Event types
  INTERNATIONAL_CONF: { label: "Conférence internationale", classes: "bg-[#FDF2F2] text-[#A31B21] border-[#C8252C]/30" },
  NATIONAL_CONF: { label: "Conférence nationale", classes: "bg-[#EBF7F0] text-[#00662F] border-[#00843D]/30" },
  INTERNATIONAL_COLLOQUIUM: { label: "Colloque international", classes: "bg-[#FDF2F2] text-[#A31B21] border-[#C8252C]/30" },
  NATIONAL_COLLOQUIUM: { label: "Colloque national", classes: "bg-[#EBF7F0] text-[#00662F] border-[#00843D]/30" },
  THEMATIC_SCHOOL: { label: "École thématique / d'été", classes: "bg-[#EBF7F0] text-[#00662F] border-[#00843D]/30" },
  STUDY_DAY: { label: "Journée d'étude", classes: "bg-[#EBF7F0] text-[#00843D] border-[#00843D]/40" },
  SEMINAR: { label: "Séminaire", classes: "bg-white text-slate-800 border-slate-300" },
  WORKSHOP: { label: "Workshop / Atelier", classes: "bg-white text-[#C8252C] border-[#C8252C]/40" },
  DOCTORAL_DAY: { label: "Journée doctorale", classes: "bg-white text-slate-800 border-slate-300" },
  ROUND_TABLE: { label: "Table ronde / Débat", classes: "bg-white text-slate-800 border-slate-300" },

  // Event formats
  IN_PERSON: { label: "Présentiel", classes: "bg-slate-100 text-slate-800 border-slate-300" },
  HYBRID: { label: "Hybride", classes: "bg-emerald-50 text-emerald-900 border-emerald-300" },
  ONLINE: { label: "En ligne", classes: "bg-sky-50 text-sky-900 border-sky-300" },

  // Registration categories
  PRESENTER: { label: "Communicant", classes: "bg-[#C8252C] text-white border-[#C8252C]" },
  LISTENER: { label: "Auditeur", classes: "bg-white text-slate-800 border-slate-300" },
  STUDENT: { label: "Étudiant", classes: "bg-[#00843D] text-white border-[#00843D]" },
  INVITED: { label: "Invité", classes: "bg-[#00662F] text-white border-[#00662F]" },
  VOLUNTEER: { label: "Bénévole", classes: "bg-slate-700 text-white border-slate-800" },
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
