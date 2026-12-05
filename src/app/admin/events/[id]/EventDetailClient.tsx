"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { WorkflowTimeline, type TimelineStep } from "@/components/WorkflowTimeline";
import { EventImageSelector, type EventImageSelection } from "@/components/EventImageSelector";
import { getEventImageSrc } from "@/lib/event-image-library";
import {
  CheckCircle2,
  XCircle,
  Send,
  UserPlus,
  Trash2,
  ExternalLink,
  Copy,
  Sparkles,
  FileText,
  Users,
  CalendarClock,
  AlertTriangle,
} from "lucide-react";

type ValidationLevelType = "N1_N4" | "N2" | "N3";

interface ValidationItem {
  id: string;
  level: ValidationLevelType;
  decision: "APPROVED" | "REFUSED";
  opinion: string;
  allocatedResources: string | null;
  budgetCode: string | null;
  createdAt: string;
  author: { name: string; globalRole: string };
}

interface CommitteeItem {
  id: string;
  name: string;
  email: string;
  affiliation: string;
  isExternal: boolean;
  role: "PRESIDENT" | "EVALUATOR";
  inviteToken: string;
  inviteAcceptedAt: string | null;
}

interface OrgCommitteeItem {
  id: string;
  name: string;
  email: string;
  affiliation: string;
  role: "PRESIDENT" | "TREASURER" | "LOGISTICS" | "COMMUNICATION" | "VOLUNTEER";
}

interface EventData {
  id: string;
  slug: string;
  title: string;
  titleEn: string | null;
  type: string;
  organizingEntityType: string;
  format: string;
  status: string;
  imageKey: string | null;
  startDate: string;
  endDate: string;
  submissionDeadline: string | null;
  venue: string;
  roomCode: string | null;
  bibArchiveRef: string | null;
  asjpIndexRef: string | null;
  objectives: string;
  estimatedBudget: number;
  budgetBreakdownJson: Array<{ label: string; amount: number }> | null;
  allocatedBudget: number | null;
  budgetCode: string | null;
  resourcesAllocated: string | null;
  reviewersPerSubmission: number;
  capacityInPerson: number;
  callOpen: boolean;
  isOverlapFlagged: boolean;
  calendarWarningsJson: Array<{ title: string; message: string }> | null;
  overlapWarningsJson: Array<{ title: string; message: string }> | null;
  submittedAt: string | null;
  publishedAt: string | null;
  faculty?: { id: string; code: string; name: string } | null;
  department?: { id: string; code: string; name: string } | null;
  laboratory?: { id: string; code: string; name: string } | null;
  organizer: { name: string; email: string; affiliation: string; globalRole: string };
  validations: ValidationItem[];
  themes: Array<{ id: string; title: string; description: string | null }>;
  committee: CommitteeItem[];
  organizingCommittee: OrgCommitteeItem[];
  _count: { submissions: number; registrations: number; sessions?: number };
}

interface AuditItem {
  id: string;
  action: string;
  reason?: string | null;
  createdAt: string;
  actor: { name: string; globalRole: string } | null;
}

const ORG_ROLE_LABELS: Record<string, string> = {
  PRESIDENT: "Président",
  TREASURER: "Trésorier (accès paiements)",
  LOGISTICS: "Logistique",
  COMMUNICATION: "Communication",
  VOLUNTEER: "Bénévole (scan jour J)",
};

const LEVEL_LABELS: Record<ValidationLevelType, string> = {
  N1_N4: "Validation N1/N4 (Département / Labo)",
  N2: "Validation N2 (Doyen de faculté)",
  N3: "Validation N3 (Rectorat)",
};

export function EventDetailClient({
  event,
  auditLogs,
  validationChain,
  activeValidationLevel,
  canValidateActive,
  isFinalActive,
  canManage,
  canSeePayments,
}: {
  event: EventData;
  auditLogs: AuditItem[];
  validationChain: ValidationLevelType[];
  activeValidationLevel: ValidationLevelType | null;
  canValidateActive: boolean;
  isFinalActive: boolean;
  canManage: boolean;
  canSeePayments: boolean;
}) {
  const router = useRouter();
  const [opinion, setOpinion] = useState("");
  const [allocatedBudget, setAllocatedBudget] = useState(String(event.estimatedBudget));
  const [allocatedResources, setAllocatedResources] = useState("Amphithéâtre principal + 2 salles + pause-café");
  const [budgetCode, setBudgetCode] = useState("PUI-2026-R6-108");
  const [loading, setLoading] = useState(false);
  const [imageSaving, setImageSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [imageSelection, setImageSelection] = useState<EventImageSelection>(null);

  // Scientific committee add form
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberAffiliation, setMemberAffiliation] = useState("");
  const [memberRole, setMemberRole] = useState<"EVALUATOR" | "PRESIDENT">("EVALUATOR");
  const [memberExternal, setMemberExternal] = useState(false);

  // Organizing committee add form
  const [orgName, setOrgName] = useState("");
  const [orgEmail, setOrgEmail] = useState("");
  const [orgAffiliation, setOrgAffiliation] = useState("Université d'Alger 1");
  const [orgRole, setOrgRole] = useState<"PRESIDENT" | "TREASURER" | "LOGISTICS" | "COMMUNICATION" | "VOLUNTEER">("VOLUNTEER");

  // Theme quick add
  const [newThemeTitle, setNewThemeTitle] = useState("");
  const [r13Rooms, setR13Rooms] = useState<Array<{ code: string; name: string; capacity: number; available?: boolean }>>([]);
  const [selectedRoom, setSelectedRoom] = useState(event.roomCode || "");

  // Dynamic W1 Timeline matching RG-02 circuit
  const w1Steps: TimelineStep[] = [
    {
      label: "Proposition & Soumission",
      description: event.submittedAt ? "Accusé horodaté enregistré" : "En cours de rédaction (brouillon)",
      state: event.submittedAt && event.status !== "DRAFT" ? "done" : "current",
      timestamp: event.submittedAt,
    },
    ...validationChain.map((lvl): TimelineStep => {
      const val = [...event.validations].reverse().find((v) => v.level === lvl);
      const isRefused =
        (lvl === "N1_N4" && event.status === "N1_REFUSED") ||
        (lvl === "N2" && event.status === "N2_REFUSED") ||
        (lvl === "N3" && event.status === "N3_REFUSED");
      const isDone =
        event.status === "PUBLISHED" ||
        event.status === "CLOSED" ||
        (val?.decision === "APPROVED" && activeValidationLevel !== lvl && !isRefused);
      const isCurrent = activeValidationLevel === lvl && !isRefused;

      return {
        label: LEVEL_LABELS[lvl],
        description: val
          ? `${val.opinion}${val.budgetCode ? ` (${val.budgetCode})` : ""}`
          : `En attente de décision (${lvl})`,
        state: isRefused ? "refused" : isDone ? "done" : isCurrent ? "current" : "upcoming",
        timestamp: val?.createdAt,
      };
    }),
    {
      label: "Publication & Appel ouvert",
      description: event.status === "PUBLISHED" ? "Page publique en ligne" : "Publiée après validation finale",
      state: event.status === "PUBLISHED" || event.status === "CLOSED" ? "done" : "upcoming",
      timestamp: event.publishedAt,
    },
  ];

  async function handleResubmit() {
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit" }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error);
      else {
        setFeedback("Dossier soumis dans le circuit de validation RG-02.");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function saveEventImage() {
    if (!imageSelection) return;
    setImageSaving(true);
    setError(null);
    setFeedback(null);
    try {
      let response: Response;
      if (imageSelection.kind === "remove") {
        response = await fetch(`/api/events/${event.id}/image`, { method: "DELETE" });
      } else {
        const formData = new FormData();
        if (imageSelection.kind === "library") {
          formData.append("imageLibraryPath", imageSelection.path);
        } else {
          formData.append("image", imageSelection.file);
        }
        response = await fetch(`/api/events/${event.id}/image`, {
          method: "PUT",
          body: formData,
        });
      }

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Impossible d'enregistrer l'image.");
        return;
      }
      setImageSelection(null);
      setFeedback("Image de la manifestation mise à jour.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Erreur réseau.");
    } finally {
      setImageSaving(false);
    }
  }

  async function handleValidate(level: ValidationLevelType, decision: "APPROVED" | "REFUSED") {
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/events/${event.id}/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level,
          decision,
          opinion,
          allocatedBudget: isFinalActive ? Number(allocatedBudget) : undefined,
          allocatedResources: isFinalActive ? allocatedResources : undefined,
          budgetCode: isFinalActive ? budgetCode : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error);
      else {
        setOpinion("");
        setFeedback(
          decision === "APPROVED"
            ? `Validation ${level} enregistrée.`
            : `Dossier refusé (${level}) et renvoyé à l'organisateur.`
        );
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/events/${event.id}/committee`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: memberName,
          email: memberEmail,
          affiliation: memberAffiliation,
          role: memberRole,
          isExternal: memberExternal,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error);
      else {
        setMemberName("");
        setMemberEmail("");
        setMemberAffiliation("");
        setFeedback("Membre ajouté au comité scientifique et invitation envoyée.");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    await fetch(`/api/events/${event.id}/committee?memberId=${memberId}`, { method: "DELETE" });
    router.refresh();
  }

  async function handleAddOrgMember(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/events/${event.id}/organizing-committee`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: orgName,
          email: orgEmail,
          affiliation: orgAffiliation,
          role: orgRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error);
      else {
        setOrgName("");
        setOrgEmail("");
        setFeedback("Membre ajouté au comité d'organisation.");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleRemoveOrgMember(memberId: string) {
    await fetch(`/api/events/${event.id}/organizing-committee?memberId=${memberId}`, { method: "DELETE" });
    router.refresh();
  }

  async function handleAddTheme(e: React.FormEvent) {
    e.preventDefault();
    if (!newThemeTitle.trim()) return;
    await fetch(`/api/events/${event.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newThemeTitle }),
    });
    setNewThemeTitle("");
    router.refresh();
  }

  async function toggleCall(callOpen: boolean) {
    const res = await fetch(`/api/events/${event.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callOpen }),
    });
    if (res.ok) router.refresh();
  }

  async function loadR13Rooms() {
    const res = await fetch(
      `/api/bonus/r13-rooms?startDate=${event.startDate}&endDate=${event.endDate}&excludeEventId=${event.id}`
    );
    if (res.ok) {
      const d = await res.json();
      setR13Rooms(d.rooms || []);
      if (d.rooms?.[0] && !selectedRoom) setSelectedRoom(d.rooms[0].code);
    }
  }

  async function runBonusAction(action: string, extra?: Record<string, string>) {
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/events/${event.id}/post-event`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error || "Erreur opération");
      else {
        setFeedback(
          d.message ||
            (d.ref
              ? `Référence générée : ${d.ref}`
              : d.document
                ? `Document généré : ${d.document.verificationCode}`
                : d.slotsCount
                  ? `Programme généré (${d.slotsCount} créneaux) et publié !`
                  : "Opération effectuée.")
        );
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function issueCommitteeCert(
    certificateType: "CERT_EVALUATOR" | "CERT_ORGANIZING" | "CERT_VOLUNTEER",
    targetId: string
  ) {
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const payload =
        certificateType === "CERT_EVALUATOR"
          ? { certificateType, committeeMemberId: targetId }
          : { certificateType, organizingMemberId: targetId };
      const res = await fetch("/api/certificates/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error);
      else setFeedback(`Attestation délivrée (${d.document.verificationCode}) — vérifiable sur /verify/${d.document.verificationCode}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top status bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={event.status} />
          <StatusBadge status={event.type} />
          <StatusBadge status={event.format} />
          {event.budgetCode && (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-mono font-semibold text-emerald-900">
              Code budgétaire : {event.budgetCode}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {event.status === "PUBLISHED" && (
            <>
              <Link
                href={`/events/${event.slug}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold"
              >
                Page publique
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              {canManage && (
                <button
                  type="button"
                  onClick={() => toggleCall(!event.callOpen)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  {event.callOpen ? "Clôturer l'appel" : "Ouvrir l'appel"}
                </button>
              )}
            </>
          )}

          {canManage && ["DRAFT", "N1_REFUSED", "N2_REFUSED", "N3_REFUSED"].includes(event.status) && (
            <button
              type="button"
              disabled={loading}
              onClick={handleResubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Soumettre pour validation
            </button>
          )}

          <Link
            href={`/admin/events/${event.id}/submissions`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
          >
            <FileText className="w-3.5 h-3.5" />
            Communications ({event._count.submissions})
          </Link>
          <Link
            href={`/admin/events/${event.id}/programme`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            Programme ({event._count.sessions ?? 0})
          </Link>
          {canSeePayments && (
            <Link
              href={`/admin/events/${event.id}/registrations`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50"
            >
              <Users className="w-3.5 h-3.5" />
              Inscriptions &amp; Paiements ({event._count.registrations})
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 text-sm text-[#C8252C] font-medium">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 font-medium">
          {feedback}
        </div>
      )}

      {canManage && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Image de la manifestation</h2>
          <EventImageSelector
            initialImageSrc={getEventImageSrc(event.id, event.imageKey)}
            selection={imageSelection}
            onChange={setImageSelection}
          />
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={!imageSelection || imageSaving}
              onClick={saveEventImage}
              className="rounded-lg bg-[#00843D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#00662F] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {imageSaving ? "Enregistrement…" : "Enregistrer l'image"}
            </button>
          </div>
        </section>
      )}

      {/* RG-03 & RG-15 Alerts */}
      {((event.calendarWarningsJson?.length ?? 0) > 0 || (event.overlapWarningsJson?.length ?? 0) > 0 || event.isOverlapFlagged) && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1.5">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            Alertes réglementaires (RG-03 / RG-15)
          </p>
          {event.calendarWarningsJson?.map((w, i) => (
            <p key={`cal-${i}`}>• {w.message}</p>
          ))}
          {event.overlapWarningsJson?.map((w, i) => (
            <p key={`ov-${i}`}>• {w.message}</p>
          ))}
        </div>
      )}

      {/* Refusal banner if returned to organizer */}
      {["N1_REFUSED", "N2_REFUSED", "N3_REFUSED"].includes(event.status) && (
        <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#C8252C] text-sm text-[#A31B21]">
          <p className="font-bold">Dossier renvoyé à l&apos;organisateur ({event.status})</p>
          <p className="mt-1">
            Motif : <strong>{event.validations[event.validations.length - 1]?.opinion}</strong>
          </p>
        </div>
      )}

      {/* Workflow W1 Timeline */}
      <WorkflowTimeline
        title={`Workflow W1 — Circuit (${validationChain.join(" → ")})`}
        steps={w1Steps}
      />

      {/* Dynamic Validation Panel (N1/N4, N2, or N3) */}
      {canValidateActive && activeValidationLevel && (
        <div className="bg-[#EBF7F0] border border-[#00843D]/30 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#00843D]" />
            <h2 className="text-base font-bold text-slate-900">
              {LEVEL_LABELS[activeValidationLevel]}
              {isFinalActive ? " — Niveau final" : ""}
            </h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1">Avis motivé *</label>
            <textarea
              rows={3}
              value={opinion}
              onChange={(e) => setOpinion(e.target.value)}
              placeholder="Saisissez votre avis motivé (obligatoire en cas d'accord ou de refus)..."
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </div>

          {isFinalActive && (
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Budget alloué (DZD) *
                </label>
                <input
                  type="number"
                  value={allocatedBudget}
                  onChange={(e) => setAllocatedBudget(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Code budgétaire *
                </label>
                <input
                  type="text"
                  value={budgetCode}
                  onChange={(e) => setBudgetCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Ressources allouées *
                </label>
                <input
                  type="text"
                  value={allocatedResources}
                  onChange={(e) => setAllocatedResources(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleValidate(activeValidationLevel, "APPROVED")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white text-sm font-semibold cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isFinalActive ? `Valider (${activeValidationLevel}) & Publier` : `Valider (${activeValidationLevel})`}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleValidate(activeValidationLevel, "REFUSED")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8252C] hover:bg-[#A31B21] text-white text-sm font-semibold cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              Refuser et renvoyer à l&apos;organisateur
            </button>
          </div>
        </div>
      )}

      {/* Details + Themes */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <h2 className="font-bold text-slate-900">Informations générales (M1)</h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-slate-500">Entité organisatrice</dt>
              <dd className="font-semibold text-slate-900">
                {event.organizingEntityType}
                {event.faculty ? ` — ${event.faculty.code}` : ""}
                {event.department ? ` / ${event.department.name}` : ""}
                {event.laboratory ? ` / ${event.laboratory.name}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Dates</dt>
              <dd className="font-semibold text-slate-900">
                {new Date(event.startDate).toLocaleDateString("fr-FR")} –{" "}
                {new Date(event.endDate).toLocaleDateString("fr-FR")}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Lieu / Salle</dt>
              <dd className="font-semibold text-slate-900">
                {event.venue} {event.roomCode ? `(${event.roomCode})` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Capacité présentiel</dt>
              <dd className="font-semibold text-slate-900">{event.capacityInPerson} places</dd>
            </div>
            <div>
              <dt className="text-slate-500">Budget estimé / alloué</dt>
              <dd className="font-semibold text-slate-900">
                {event.estimatedBudget.toLocaleString("fr-FR")} DZD
                {event.allocatedBudget !== null && ` / ${event.allocatedBudget.toLocaleString("fr-FR")} DZD`}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Ressources allouées</dt>
              <dd className="font-semibold text-slate-900">{event.resourcesAllocated || "—"}</dd>
            </div>
          </dl>
          {event.budgetBreakdownJson && event.budgetBreakdownJson.length > 0 && (
            <div className="pt-2 border-t border-slate-100 text-xs">
              <p className="font-semibold text-slate-700 mb-1">Détail du budget par poste :</p>
              <ul className="space-y-1">
                {event.budgetBreakdownJson.map((b, i) => (
                  <li key={i} className="flex justify-between text-slate-600">
                    <span>{b.label}</span>
                    <span className="font-mono font-semibold">{b.amount.toLocaleString("fr-FR")} DZD</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-sm text-slate-700 pt-2 border-t border-slate-100">{event.objectives}</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <h2 className="font-bold text-slate-900">Thèmes ({event.themes.length})</h2>
          <ul className="space-y-2 text-sm">
            {event.themes.map((th) => (
              <li key={th.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="font-semibold text-slate-900">{th.title}</p>
                {th.description && <p className="text-xs text-slate-600">{th.description}</p>}
              </li>
            ))}
          </ul>
          {canManage && (
            <form onSubmit={handleAddTheme} className="flex gap-2 pt-2">
              <input
                type="text"
                value={newThemeTitle}
                onChange={(e) => setNewThemeTitle(e.target.value)}
                placeholder="Nouveau thème..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold cursor-pointer"
              >
                Ajouter
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Scientific Committee */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-sm">
        <div>
          <h2 className="font-bold text-slate-900">Comité scientifique</h2>
          <p className="text-xs text-slate-600">
            Les membres externes reçoivent un lien d&apos;invitation unique leur ouvrant directement l&apos;espace d&apos;évaluation.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 pr-3">Nom</th>
                <th className="py-2 pr-3">Affiliation</th>
                <th className="py-2 pr-3">Rôle</th>
                <th className="py-2 pr-3">Statut invitation</th>
                <th className="py-2 pr-3">Lien invité</th>
                {canManage && <th className="py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {event.committee.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-slate-900">{m.name}</p>
                    <p className="text-slate-500 font-mono">{m.email}</p>
                  </td>
                  <td className="py-2.5 pr-3">
                    {m.affiliation}{" "}
                    {m.isExternal && (
                      <span className="ml-1 px-1.5 py-0.5 rounded bg-violet-100 text-violet-900 font-semibold">
                        Externe
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 font-semibold">
                    {m.role === "PRESIDENT" ? "Président" : "Évaluateur"}
                  </td>
                  <td className="py-2.5 pr-3">
                    {m.inviteAcceptedAt ? (
                      <span className="text-[#00843D] font-semibold">Acceptée</span>
                    ) : (
                      <span className="text-[#C8252C] font-semibold">En attente</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    <Link
                      href={`/invite/${m.inviteToken}`}
                      className="inline-flex items-center gap-1 text-[#00843D] font-mono hover:underline"
                    >
                      <Copy className="w-3 h-3" />
                      /invite/{m.inviteToken.slice(0, 10)}…
                    </Link>
                  </td>
                  {canManage && (
                    <td className="py-2.5 text-right space-x-1 whitespace-nowrap">
                      {m.role === "EVALUATOR" && (
                        <button
                          type="button"
                          onClick={() => issueCommitteeCert("CERT_EVALUATOR", m.id)}
                          className="px-2 py-1 rounded bg-[#EBF7F0] text-[#00662F] font-semibold hover:bg-emerald-100 cursor-pointer"
                        >
                          Attestation
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m.id)}
                        className="p-1.5 text-[#C8252C] hover:bg-rose-50 rounded cursor-pointer"
                        aria-label="Retirer du comité"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canManage && (
          <form onSubmit={handleAddMember} className="pt-4 border-t border-slate-200 grid sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nom complet</label>
              <input
                type="text"
                required
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Pr. Karim Zidoune"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
              <input
                type="email"
                required
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="k.zidoune@cnrs.fr"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Affiliation</label>
              <input
                type="text"
                required
                value={memberAffiliation}
                onChange={(e) => setMemberAffiliation(e.target.value)}
                placeholder="CNRS Paris"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rôle</label>
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as "EVALUATOR" | "PRESIDENT")}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="EVALUATOR">Évaluateur</option>
                <option value="PRESIDENT">Président</option>
              </select>
            </div>
            <div className="sm:col-span-1 flex items-center gap-1.5">
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={memberExternal}
                  onChange={(e) => setMemberExternal(e.target.checked)}
                />
                Ext.
              </label>
            </div>
            <div className="sm:col-span-12 flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Inviter au comité scientifique
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Organizing Committee */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-sm">
        <div>
          <h2 className="font-bold text-slate-900">
            Comité d&apos;organisation ({event.organizingCommittee.length})
          </h2>
          <p className="text-xs text-slate-600">
            Seuls l&apos;organisateur et le trésorier ont accès aux données financières/paiements. Les bénévoles bénéficient d&apos;une inscription gratuite et du scan de badges jour J.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 pr-3">Nom</th>
                <th className="py-2 pr-3">Affiliation</th>
                <th className="py-2 pr-3">Rôle</th>
                {canManage && <th className="py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {event.organizingCommittee.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 pr-3">
                    <p className="font-semibold text-slate-900">{m.name}</p>
                    <p className="text-slate-500 font-mono">{m.email}</p>
                  </td>
                  <td className="py-2 pr-3">{m.affiliation}</td>
                  <td className="py-2 pr-3 font-semibold text-[#00662F]">
                    {ORG_ROLE_LABELS[m.role] || m.role}
                  </td>
                  {canManage && (
                    <td className="py-2 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          issueCommitteeCert(
                            m.role === "VOLUNTEER" ? "CERT_VOLUNTEER" : "CERT_ORGANIZING",
                            m.id
                          )
                        }
                        className="px-2 py-1 rounded bg-[#EBF7F0] text-[#00662F] font-semibold hover:bg-emerald-100 cursor-pointer"
                      >
                        Attestation
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveOrgMember(m.id)}
                        className="p-1.5 text-[#C8252C] hover:bg-rose-50 rounded cursor-pointer"
                        aria-label="Retirer du comité d'organisation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canManage && (
          <form onSubmit={handleAddOrgMember} className="pt-4 border-t border-slate-200 grid sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nom complet</label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Nom du membre"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
              <input
                type="email"
                required
                value={orgEmail}
                onChange={(e) => setOrgEmail(e.target.value)}
                placeholder="membre@univ.dz"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Affiliation</label>
              <input
                type="text"
                required
                value={orgAffiliation}
                onChange={(e) => setOrgAffiliation(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Fonction</label>
              <select
                value={orgRole}
                onChange={(e) => setOrgRole(e.target.value as typeof orgRole)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="PRESIDENT">Président</option>
                <option value="TREASURER">Trésorier</option>
                <option value="LOGISTICS">Logistique</option>
                <option value="COMMUNICATION">Communication</option>
                <option value="VOLUNTEER">Bénévole</option>
              </select>
            </div>
            <div className="sm:col-span-12 flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Ajouter au comité d&apos;organisation
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Rooms R13 + Post-event */}
      {canManage && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-900">
            Salles (Entité / R13) &amp; Outils complémentaires
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadR13Rooms}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Vérifier disponibilités salles (RG-04)
            </button>
            {r13Rooms.length > 0 && (
              <>
                <select
                  value={selectedRoom}
                  onChange={(e) => setSelectedRoom(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  {r13Rooms.map((r) => (
                    <option key={r.code} value={r.code} disabled={r.available === false}>
                      {r.code} — {r.name} ({r.capacity} pl.){r.available === false ? " [OCCUPÉE]" : ""}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runBonusAction("assign_room", { roomCode: selectedRoom })}
                  className="px-3 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold cursor-pointer"
                >
                  Réserver salle
                </button>
              </>
            )}
            {event.roomCode && (
              <span className="px-2.5 py-1 rounded bg-[#EBF7F0] text-[#00662F] text-xs font-mono font-semibold">
                Salle réservée : {event.roomCode}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={loading}
              onClick={() => runBonusAction("generate_proceedings")}
              className="px-3 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
            >
              Générer Actes PDF
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => runBonusAction("archive_bib")}
              className="px-3 py-2 rounded-lg border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Archiver BIB {event.bibArchiveRef ? `✓ ${event.bibArchiveRef}` : ""}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => runBonusAction("index_asjp")}
              className="px-3 py-2 rounded-lg border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Indexer ASJP {event.asjpIndexRef ? `✓ ${event.asjpIndexRef}` : ""}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => runBonusAction("generate_final_report")}
              className="px-3 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
            >
              Rapport final PDF
            </button>
          </div>
        </div>
      )}

      {/* Audit Log */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h2 className="font-bold text-slate-900 mb-3">Journal d&apos;audit horodaté (RG-13)</h2>
        <ul className="space-y-2 text-xs">
          {auditLogs.map((log) => (
            <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b border-slate-100">
              <span>
                <strong className="font-mono text-[#00662F]">{log.action}</strong> —{" "}
                {log.actor ? `${log.actor.name} (${log.actor.globalRole})` : "Système"}
                {log.reason && <span className="text-slate-600"> — « {log.reason} »</span>}
              </span>
              <span className="font-mono text-slate-500">
                {new Date(log.createdAt).toLocaleString("fr-FR")}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
