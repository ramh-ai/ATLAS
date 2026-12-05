"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StatusBadge } from "@/components/StatusBadge";
import { WorkflowTimeline, type TimelineStep } from "@/components/WorkflowTimeline";
import {
  CalendarClock,
  Plus,
  Trash2,
  UserPlus,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Video,
  MapPin,
} from "lucide-react";

interface SessionItem {
  id: string;
  title: string;
  type: "ORAL" | "POSTER" | "KEYNOTE";
  startTime: string;
  endTime: string;
  roomCode: string | null;
  visioUrl: string | null;
  chairName: string | null;
  isCompleted: boolean;
  publishedAt: string | null;
  theme: { id: string; title: string } | null;
  presentations: Array<{
    id: string;
    speakerMode: "IN_PERSON" | "REMOTE";
    invitedSpeaker: { id: string; name: string; affiliation: string; topic: string | null } | null;
    submission: { id: string; number: string; title: string; status: string } | null;
  }>;
}

interface InvitedItem {
  id: string;
  name: string;
  email: string;
  affiliation: string;
  topic: string | null;
  mode: "IN_PERSON" | "REMOTE";
}

interface AcceptedSubItem {
  id: string;
  number: string;
  title: string;
  status: string;
  presentationType: string;
  theme: { title: string };
  hasPaidAuthor: boolean;
}

export function ProgrammeClient({
  event,
  canManage,
  themes,
  rooms,
  sessions,
  invitedSpeakers,
  acceptedSubmissions,
}: {
  event: { id: string; slug: string; title: string; format: string; isPublished: boolean; startDate: string; paymentDeadlineDays: number };
  canManage: boolean;
  themes: Array<{ id: string; title: string }>;
  rooms: Array<{ code: string; name: string; capacity: number }>;
  sessions: SessionItem[];
  invitedSpeakers: InvitedItem[];
  acceptedSubmissions: AcceptedSubItem[];
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // New session form
  const defaultDate = event.startDate.slice(0, 10);
  const [sessTitle, setSessTitle] = useState("");
  const [sessType, setSessType] = useState<"ORAL" | "POSTER" | "KEYNOTE">("ORAL");
  const [sessThemeId, setSessThemeId] = useState(themes[0]?.id || "");
  const [sessStart, setSessStart] = useState(`${defaultDate}T09:00`);
  const [sessEnd, setSessEnd] = useState(`${defaultDate}T11:00`);
  const [sessRoom, setSessRoom] = useState(rooms[0]?.code || "");
  const [sessVisio, setSessVisio] = useState(
    event.format === "HYBRID" || event.format === "ONLINE"
      ? `https://meet.pui-r6.univ.dz/${event.slug}`
      : ""
  );
  const [sessChair, setSessChair] = useState("");

  // New invited speaker form
  const [invName, setInvName] = useState("");
  const [invEmail, setInvEmail] = useState("");
  const [invAff, setInvAff] = useState("");
  const [invTopic, setInvTopic] = useState("");
  const [invMode, setInvMode] = useState<"IN_PERSON" | "REMOTE">("REMOTE");

  // Assign presentation state
  const [assignTargetSession, setAssignTargetSession] = useState<Record<string, string>>({});
  const [assignMode, setAssignMode] = useState<Record<string, "IN_PERSON" | "REMOTE">>({});

  const unpaidAccepted = acceptedSubmissions.filter(
    (s) => s.status !== "WITHDRAWN_UNPAID" && !s.hasPaidAuthor
  );

  const w3Steps: TimelineStep[] = [
    {
      label: "Sessions créées",
      description: `${sessions.length} session(s) configurée(s)`,
      state: sessions.length > 0 ? "done" : "current",
    },
    {
      label: "Conférenciers invités",
      description: `${invitedSpeakers.length} invité(s) avec inscription gratuite`,
      state: invitedSpeakers.length > 0 ? "done" : "upcoming",
    },
    {
      label: `Contrôle paiement RG-08 (J-${event.paymentDeadlineDays})`,
      description:
        unpaidAccepted.length > 0
          ? `${unpaidAccepted.length} communication(s) acceptée(s) sans auteur payé`
          : "Toutes les communications programmées ont un auteur payé",
      state: unpaidAccepted.length > 0 ? "current" : "done",
    },
    {
      label: "Programme publié",
      description: "Visible sur la page publique et exportable en PDF",
      state: sessions.length > 0 ? "done" : "upcoming",
    },
  ];

  async function createSession(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch(`/api/events/${event.id}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: sessTitle,
          type: sessType,
          themeId: sessThemeId || null,
          startTime: new Date(sessStart).toISOString(),
          endTime: new Date(sessEnd).toISOString(),
          roomCode: sessRoom || null,
          visioUrl: sessVisio || null,
          chairName: sessChair || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error);
      else {
        setSessTitle("");
        setBanner("Session ajoutée au programme et journalisée (RG-13).");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function addInvitedSpeaker(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch(`/api/events/${event.id}/invited-speakers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: invName,
          email: invEmail,
          affiliation: invAff,
          topic: invTopic,
          mode: invMode,
        }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error);
      else {
        setInvName("");
        setInvEmail("");
        setInvAff("");
        setInvTopic("");
        setBanner("Conférencier invité enregistré avec inscription gratuite automatique.");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function assignToSession(
    sessionId: string,
    payload: { submissionId?: string; invitedSpeakerId?: string },
    key: string
  ) {
    setLoading(true);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch(`/api/events/${event.id}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_presentation",
          sessionId,
          ...payload,
          speakerMode: assignMode[key] || "IN_PERSON",
        }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error);
      else {
        setBanner("Intervenant programmé dans la session.");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function runRg08(mode: "remind" | "withdraw") {
    setLoading(true);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch(`/api/events/${event.id}/rg08-check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error);
      else {
        setBanner(
          mode === "remind"
            ? `Rappel RG-08 envoyé pour ${d.unpaidCount} communication(s) (${(d.numbers || []).join(", ") || "aucune"}).`
            : `Retrait RG-08 exécuté : ${d.withdrawnCount} communication(s) retirée(s) du programme et du livre des résumés (${(d.numbers || []).join(", ") || "aucune"}).`
        );
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function toggleCompleted(sessionId: string, isCompleted: boolean) {
    await fetch(`/api/events/${event.id}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_completed", sessionId, isCompleted }),
    });
    router.refresh();
  }

  async function publishSession(sessionId: string) {
    setLoading(true);
    setError(null);
    setBanner(null);
    try {
      const response = await fetch(`/api/events/${event.id}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish_session", sessionId }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "La publication de la session a échoué.");
        return;
      }
      setBanner("Session publiée. Les utilisateurs concernés ont été avertis dans l’application.");
      router.refresh();
    } catch {
      setError("Impossible de publier la session. Réessayez.");
    } finally {
      setLoading(false);
    }
  }

  async function deleteSession(sessionId: string) {
    await fetch(`/api/events/${event.id}/sessions?sessionId=${sessionId}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/admin/events/${event.id}`} className="text-xs font-semibold text-[#00843D] hover:underline">
          ← Retour à la fiche manifestation
        </Link>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/events/${event.id}/editions?type=programme`}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Télécharger Programme PDF
          </a>
          <a
            href={`/api/events/${event.id}/editions?type=abstract_book`}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
          >
            Livre des résumés PDF
          </a>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 text-sm text-[#C8252C] font-medium">
          {error}
        </div>
      )}
      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 font-medium">
          {banner}
        </div>
      )}

      <WorkflowTimeline title="Workflow W3 — Programme & Règle RG-08" steps={w3Steps} />

      {/* RG-08 Enforcement Panel */}
      <section className="bg-amber-50 border border-amber-300 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-amber-950 flex items-center gap-2 text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              Contrôle RG-08 — Paiement des auteurs acceptés (J-{event.paymentDeadlineDays})
            </h2>
            <p className="text-xs text-amber-900 mt-0.5">
              Une communication acceptée reste au programme uniquement si au moins un auteur est inscrit et a payé avant J-{event.paymentDeadlineDays}.
            </p>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => runRg08("remind")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                Envoyer rappel J-7
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => runRg08("withdraw")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C8252C] hover:bg-[#A31B21] text-white text-xs font-semibold cursor-pointer"
              >
                Exécuter retrait automatique RG-08
              </button>
            </div>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
          {acceptedSubmissions.map((s) => (
            <div
              key={s.id}
              className={`p-3 rounded-lg border bg-white ${
                s.status === "WITHDRAWN_UNPAID"
                  ? "border-slate-300 opacity-70"
                  : s.hasPaidAuthor
                    ? "border-emerald-300"
                    : "border-[#C8252C]/50"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono font-bold text-slate-900">{s.number}</span>
                <StatusBadge status={s.status} />
              </div>
              <p className="font-semibold text-slate-800 mt-1 line-clamp-1">{s.title}</p>
              <p className="mt-1">
                {s.status === "WITHDRAWN_UNPAID" ? (
                  <span className="text-slate-600 font-semibold">Retirée du programme</span>
                ) : s.hasPaidAuthor ? (
                  <span className="text-[#00843D] font-semibold">✓ Auteur inscrit &amp; payé</span>
                ) : (
                  <span className="text-[#C8252C] font-semibold">⚠ Aucun auteur payé (cible RG-08)</span>
                )}
              </p>
              {canManage && s.status !== "WITHDRAWN_UNPAID" && sessions.length > 0 && (
                <div className="mt-2 flex gap-1.5 items-center">
                  <select
                    value={assignTargetSession[s.id] || sessions[0].id}
                    onChange={(e) => setAssignTargetSession({ ...assignTargetSession, [s.id]: e.target.value })}
                    className="flex-1 px-2 py-1 rounded border border-slate-300 text-[11px] bg-white"
                  >
                    {sessions.map((sess) => (
                      <option key={sess.id} value={sess.id}>
                        {sess.title.slice(0, 24)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      assignToSession(assignTargetSession[s.id] || sessions[0].id, { submissionId: s.id }, s.id)
                    }
                    className="px-2 py-1 rounded bg-[#00843D] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    + Session
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Sessions list */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h2 className="font-bold text-slate-900 flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-[#00843D]" />
          Sessions du programme ({sessions.length})
        </h2>

        <div className="space-y-3">
          {sessions.map((sess) => (
            <div key={sess.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded bg-[#00843D] text-white font-bold">{sess.type}</span>
                    <span className="font-mono font-semibold text-slate-700">
                      {new Date(sess.startTime).toLocaleDateString("fr-FR")}{" "}
                      {new Date(sess.startTime).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      {" – "}
                      {new Date(sess.endTime).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    {sess.roomCode && (
                      <span className="inline-flex items-center gap-1 text-slate-600">
                        <MapPin className="w-3.5 h-3.5 text-[#C8252C]" /> {sess.roomCode}
                      </span>
                    )}
                    {sess.visioUrl && (
                      <span className="inline-flex items-center gap-1 text-[#00662F]">
                        <Video className="w-3.5 h-3.5" /> Visio configurée
                      </span>
                    )}
                    {sess.isCompleted && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> Session tenue
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded font-semibold ${sess.publishedAt ? "bg-emerald-100 text-emerald-900" : "bg-slate-200 text-slate-700"}`}>
                      {sess.publishedAt ? "Publiée" : "Brouillon"}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 mt-1">{sess.title}</h3>
                  {sess.chairName && (
                    <p className="text-xs text-slate-600">Président de séance : {sess.chairName}</p>
                  )}
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-2">
                    {!sess.publishedAt && (
                      <button
                        type="button"
                        onClick={() => publishSession(sess.id)}
                        disabled={!event.isPublished || loading}
                        title={!event.isPublished ? "La manifestation doit d’abord être publiée." : undefined}
                        className="px-2.5 py-1.5 rounded-lg bg-[#00843D] text-xs font-semibold text-white hover:bg-[#00662F] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Publier la session
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleCompleted(sess.id, !sess.isCompleted)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      {sess.isCompleted ? "Marquer non tenue" : "Valider tenue"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSession(sess.id)}
                      className="p-1.5 text-[#C8252C] hover:bg-rose-50 rounded cursor-pointer"
                      aria-label="Supprimer la session"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {sess.presentations.length > 0 && (
                <ul className="space-y-1.5 pt-2 border-t border-slate-200 text-xs">
                  {sess.presentations.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200">
                      {p.invitedSpeaker ? (
                        <span>
                          <strong className="text-[#00662F]">[Invité] {p.invitedSpeaker.name}</strong> ({p.invitedSpeaker.affiliation})
                          {p.invitedSpeaker.topic ? ` — ${p.invitedSpeaker.topic}` : ""}
                        </span>
                      ) : p.submission ? (
                        <span>
                          <strong className="font-mono">{p.submission.number}</strong> — {p.submission.title}
                        </span>
                      ) : null}
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold">
                        {p.speakerMode === "REMOTE" ? "À distance" : "Sur place"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        {canManage && (
          <form onSubmit={createSession} className="pt-4 border-t border-slate-200 grid sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Titre de session *</label>
              <input type="text" required value={sessTitle} onChange={(e) => setSessTitle(e.target.value)} placeholder="Session Orale 2 — Edge AI" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
              <select value={sessType} onChange={(e) => setSessType(e.target.value as typeof sessType)} className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white">
                <option value="ORAL">Orale</option>
                <option value="POSTER">Posters</option>
                <option value="KEYNOTE">Conférence invitée</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Début *</label>
              <input type="datetime-local" required value={sessStart} onChange={(e) => setSessStart(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Fin *</label>
              <input type="datetime-local" required value={sessEnd} onChange={(e) => setSessEnd(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Thème</label>
              <select value={sessThemeId} onChange={(e) => setSessThemeId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white">
                <option value="">-- Général --</option>
                {themes.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Salle</label>
              <select value={sessRoom} onChange={(e) => setSessRoom(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white">
                <option value="">-- Aucune (en ligne) --</option>
                {rooms.map((r) => (
                  <option key={r.code} value={r.code}>{r.code} — {r.name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lien visio {(event.format === "HYBRID" || event.format === "ONLINE") ? "*" : "(optionnel)"}
              </label>
              <input type="url" value={sessVisio} onChange={(e) => setSessVisio(e.target.value)} placeholder="https://meet..." className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Président de séance</label>
              <input type="text" value={sessChair} onChange={(e) => setSessChair(e.target.value)} placeholder="Pr. Rachid Amrani" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            </div>
            <div className="sm:col-span-12 flex justify-end">
              <button type="submit" disabled={loading} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Ajouter la session
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Invited Speakers */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h2 className="font-bold text-slate-900">Conférenciers invités ({invitedSpeakers.length})</h2>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          {invitedSpeakers.map((inv) => (
            <div key={inv.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{inv.name}</p>
                  <p className="text-slate-600">{inv.affiliation} • {inv.email}</p>
                  {inv.topic && <p className="text-slate-700 mt-1">{inv.topic}</p>}
                </div>
                <span className="px-2 py-0.5 rounded bg-[#EBF7F0] text-[#00662F] font-semibold">
                  {inv.mode === "REMOTE" ? "À distance" : "Présentiel"}
                </span>
              </div>
              {canManage && sessions.length > 0 && (
                <div className="flex gap-1.5 items-center pt-1">
                  <select
                    value={assignTargetSession[inv.id] || sessions[0].id}
                    onChange={(e) => setAssignTargetSession({ ...assignTargetSession, [inv.id]: e.target.value })}
                    className="flex-1 px-2 py-1 rounded border border-slate-300 text-[11px] bg-white"
                  >
                    {sessions.map((sess) => (
                      <option key={sess.id} value={sess.id}>{sess.title.slice(0, 26)}</option>
                    ))}
                  </select>
                  <select
                    value={assignMode[inv.id] || inv.mode}
                    onChange={(e) => setAssignMode({ ...assignMode, [inv.id]: e.target.value as "IN_PERSON" | "REMOTE" })}
                    className="px-2 py-1 rounded border border-slate-300 text-[11px] bg-white"
                  >
                    <option value="IN_PERSON">Sur place</option>
                    <option value="REMOTE">À distance</option>
                  </select>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      assignToSession(assignTargetSession[inv.id] || sessions[0].id, { invitedSpeakerId: inv.id }, inv.id)
                    }
                    className="px-2 py-1 rounded bg-[#00843D] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    + Programme
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {canManage && (
          <form onSubmit={addInvitedSpeaker} className="pt-4 border-t border-slate-200 grid sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nom complet *</label>
              <input type="text" required value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="Pr. Salima Benabid" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail *</label>
              <input type="email" required value={invEmail} onChange={(e) => setInvEmail(e.target.value)} placeholder="s.benabid@mit.edu" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Affiliation *</label>
              <input type="text" required value={invAff} onChange={(e) => setInvAff(e.target.value)} placeholder="MIT" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mode</label>
              <select value={invMode} onChange={(e) => setInvMode(e.target.value as "IN_PERSON" | "REMOTE")} className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white">
                <option value="REMOTE">À distance</option>
                <option value="IN_PERSON">Présentiel</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sujet Keynote</label>
              <input type="text" value={invTopic} onChange={(e) => setInvTopic(e.target.value)} placeholder="Thème plénière" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            </div>
            <div className="sm:col-span-12 flex justify-end">
              <button type="submit" disabled={loading} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer">
                <UserPlus className="w-3.5 h-3.5" /> Ajouter invité (inscription gratuite)
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
