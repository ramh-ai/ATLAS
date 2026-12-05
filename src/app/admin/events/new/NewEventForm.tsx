"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Save, Send, AlertTriangle, Info } from "lucide-react";
import { EventImageSelector, type EventImageSelection } from "@/components/EventImageSelector";

interface FacultyOption {
  id: string;
  code: string;
  name: string;
  departments: Array<{ id: string; code: string; name: string }>;
  laboratories: Array<{ id: string; code: string; name: string; departmentId: string | null }>;
}

interface RoomOption {
  code: string;
  name: string;
  capacity: number;
  isR13: boolean;
  available: boolean;
  source: string;
}

interface CalendarItem {
  id: string;
  title: string;
  type: string;
  startDate: string;
  endDate: string;
}

interface SettingsData {
  delayInternationalDays: number;
  delayNationalDays: number;
  delayLocalDays: number;
}

const EVENT_TYPE_OPTIONS = [
  { value: "STUDY_DAY", label: "Journée d'étude (Locale — 30 j)", scope: "LOCAL" },
  { value: "SEMINAR", label: "Séminaire (Locale — 30 j)", scope: "LOCAL" },
  { value: "WORKSHOP", label: "Workshop / Atelier (Locale — 30 j)", scope: "LOCAL" },
  { value: "DOCTORAL_DAY", label: "Journée doctorale (Locale — 30 j)", scope: "LOCAL" },
  { value: "ROUND_TABLE", label: "Table ronde / Conférence-débat (Locale — 30 j)", scope: "LOCAL" },
  { value: "NATIONAL_CONF", label: "Conférence nationale (Nationale — 60 j)", scope: "NATIONAL" },
  { value: "NATIONAL_COLLOQUIUM", label: "Colloque national (Nationale — 60 j)", scope: "NATIONAL" },
  { value: "THEMATIC_SCHOOL", label: "École thématique / d'été (Nationale — 60 j)", scope: "NATIONAL" },
  { value: "INTERNATIONAL_CONF", label: "Conférence internationale (Internationale — 90 j)", scope: "INTERNATIONAL" },
  { value: "INTERNATIONAL_COLLOQUIUM", label: "Colloque international (Internationale — 90 j)", scope: "INTERNATIONAL" },
] as const;

export function NewEventForm({
  defaultFacultyId,
  defaultDepartmentId,
  defaultLaboratoryId,
}: {
  defaultFacultyId?: string | null;
  defaultDepartmentId?: string | null;
  defaultLaboratoryId?: string | null;
} = {}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [type, setType] = useState<string>("STUDY_DAY");
  const [organizingEntityType, setOrganizingEntityType] = useState<"LAB" | "DEPARTMENT" | "FACULTY" | "RECTORATE">("LAB");
  const [facultyId, setFacultyId] = useState(defaultFacultyId || "");
  const [departmentId, setDepartmentId] = useState(defaultDepartmentId || "");
  const [laboratoryId, setLaboratoryId] = useState(defaultLaboratoryId || "");
  const [format, setFormat] = useState<"IN_PERSON" | "HYBRID" | "ONLINE">("IN_PERSON");
  const [startDate, setStartDate] = useState(() => {
    const d = new Date(Date.now() + 45 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date(Date.now() + 46 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [submissionDeadline, setSubmissionDeadline] = useState(() => {
    const d = new Date(Date.now() + 25 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [venue, setVenue] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [objectives, setObjectives] = useState("");
  const [capacityInPerson, setCapacityInPerson] = useState("150");
  const [reviewersPerSubmission, setReviewersPerSubmission] = useState("2");
  const [feePresenter, setFeePresenter] = useState("5000");
  const [feeListener, setFeeListener] = useState("2500");
  const [feeStudent, setFeeStudent] = useState("1000");
  const [feePresenterOnline, setFeePresenterOnline] = useState("3000");
  const [feeListenerOnline, setFeeListenerOnline] = useState("1500");
  const [feeStudentOnline, setFeeStudentOnline] = useState("500");
  const [budgetBreakdown, setBudgetBreakdown] = useState([
    { label: "Restauration & pauses-café", amount: 150000 },
    { label: "Impression badges, actes & kits", amount: 100000 },
  ]);
  const [themes, setThemes] = useState([{ title: "", description: "" }]);
  const [imageSelection, setImageSelection] = useState<EventImageSelection>(null);

  const [faculties, setFaculties] = useState<FacultyOption[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [calendarEntries, setCalendarEntries] = useState<CalendarItem[]>([]);
  const [settings, setSettings] = useState<SettingsData>({
    delayInternationalDays: 90,
    delayNationalDays: 60,
    delayLocalDays: 30,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/referentials")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setFaculties(d.faculties || []);
        setCalendarEntries(d.calendarEntries || []);
        if (d.settings) setSettings(d.settings);
        const preferredFac =
          d.faculties?.find((f: FacultyOption) => f.id === defaultFacultyId) || d.faculties?.[0];
        if (preferredFac) {
          setFacultyId(preferredFac.id);
          const preferredDept =
            preferredFac.departments?.find((dp: { id: string }) => dp.id === defaultDepartmentId) ||
            preferredFac.departments?.[0];
          if (preferredDept) setDepartmentId(preferredDept.id);
          const preferredLab =
            preferredFac.laboratories?.find((lb: { id: string }) => lb.id === defaultLaboratoryId) ||
            preferredFac.laboratories?.[0];
          if (preferredLab) setLaboratoryId(preferredLab.id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!startDate || !endDate) return;
    const params = new URLSearchParams({ startDate, endDate });
    if (facultyId) params.set("facultyId", facultyId);
    fetch(`/api/bonus/r13-rooms?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.rooms) setRooms(d.rooms);
      })
      .catch(() => {});
  }, [startDate, endDate, facultyId]);

  const selectedFaculty = useMemo(
    () => faculties.find((f) => f.id === facultyId) || null,
    [faculties, facultyId]
  );

  const estimatedBudget = useMemo(
    () => budgetBreakdown.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [budgetBreakdown]
  );

  const typeMeta = EVENT_TYPE_OPTIONS.find((t) => t.value === type) || EVENT_TYPE_OPTIONS[0];
  const requiredDays =
    typeMeta.scope === "INTERNATIONAL"
      ? settings.delayInternationalDays
      : typeMeta.scope === "NATIONAL"
        ? settings.delayNationalDays
        : settings.delayLocalDays;

  const actualDays = useMemo(() => {
    if (!startDate) return 0;
    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const s = new Date(startDate);
    const startUtc = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
    return Math.floor((startUtc - todayUtc) / 86400000);
  }, [startDate]);

  const rg14Blocked = actualDays < requiredDays;

  const circuitPreview = useMemo(() => {
    if (organizingEntityType === "RECTORATE") return "N3 (Rectorat seul)";
    const isFull = typeMeta.scope === "INTERNATIONAL" || typeMeta.scope === "NATIONAL";
    if (organizingEntityType === "FACULTY") return isFull ? "N2 → N3" : "N2 (Doyen)";
    return isFull ? "N1/N4 → N2 → N3" : "N1/N4 → N2";
  }, [organizingEntityType, typeMeta.scope]);

  const calendarConflicts = useMemo(() => {
    if (!startDate || !endDate) return [];
    const s = new Date(startDate).getTime();
    const e = new Date(endDate).getTime();
    return calendarEntries.filter((c) => {
      const cs = new Date(c.startDate).getTime();
      const ce = new Date(c.endDate).getTime();
      return cs <= e && ce >= s;
    });
  }, [calendarEntries, startDate, endDate]);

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
      const validBudget = budgetBreakdown.filter((b) => b.label.trim().length >= 2);
      const eventData = {
        title,
        titleEn: titleEn || null,
        type,
        organizingEntityType,
        facultyId: organizingEntityType === "RECTORATE" ? null : facultyId || null,
        departmentId:
          organizingEntityType === "DEPARTMENT" || organizingEntityType === "LAB"
            ? departmentId || null
            : null,
        laboratoryId: organizingEntityType === "LAB" ? laboratoryId || null : null,
        format,
        startDate,
        endDate,
        submissionDeadline: submissionDeadline || null,
        venue: venue || (format === "ONLINE" ? "Plateforme visio PUI-R6" : ""),
        roomCode: format === "ONLINE" ? null : roomCode || null,
        objectives,
        estimatedBudget,
        budgetBreakdown: validBudget,
        capacityInPerson: Number(capacityInPerson),
        reviewersPerSubmission: Number(reviewersPerSubmission),
        feePresenter: Number(feePresenter),
        feeListener: Number(feeListener),
        feeStudent: Number(feeStudent),
        feePresenterOnline: Number(feePresenterOnline),
        feeListenerOnline: Number(feeListenerOnline),
        feeStudentOnline: Number(feeStudentOnline),
        themes: validThemes,
        action,
      };
      const formData = new FormData();
      formData.append("event", JSON.stringify(eventData));
      if (imageSelection?.kind === "library") {
        formData.append("imageLibraryPath", imageSelection.path);
      } else if (imageSelection?.kind === "upload") {
        formData.append("image", imageSelection.file);
      }

      const res = await fetch("/api/events", {
        method: "POST",
        body: formData,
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

      {/* RG-14 & RG-02 Live Banner */}
      <div className="grid sm:grid-cols-2 gap-3">
        <div
          className={`p-3 rounded-xl border text-xs ${
            rg14Blocked
              ? "bg-[#FDF2F2] border-[#C8252C]/40 text-[#A31B21]"
              : "bg-[#EBF7F0] border-[#00843D]/30 text-[#00662F]"
          }`}
        >
          <p className="font-bold flex items-center gap-1.5">
            {rg14Blocked ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <Info className="w-4 h-4 shrink-0" />}
            RG-14 Délai de dépôt ({typeMeta.scope})
          </p>
          <p className="mt-1">
            Requis : <strong>{requiredDays} j</strong> • Actuel : <strong>{actualDays} j</strong>
            {rg14Blocked ? " — Soumission bloquée (brouillon autorisé)." : " — Conforme."}
          </p>
        </div>

        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800">
          <p className="font-bold">RG-02 Circuit automatique de validation</p>
          <p className="mt-1 font-mono font-semibold text-[#00662F]">{circuitPreview}</p>
        </div>
      </div>

      {calendarConflicts.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            RG-03 Avertissement calendrier universitaire :
          </p>
          {calendarConflicts.map((c) => (
            <p key={c.id}>
              • {c.title} ({new Date(c.startDate).toLocaleDateString("fr-FR")} –{" "}
              {new Date(c.endDate).toLocaleDateString("fr-FR")})
            </p>
          ))}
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
            Intitulé en anglais (page publique internationale)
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
            Type de manifestation (liste fixe Rectorat) *
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
          >
            {EVENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Entité organisatrice *
          </label>
          <select
            value={organizingEntityType}
            onChange={(e) => setOrganizingEntityType(e.target.value as typeof organizingEntityType)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="LAB">Laboratoire de recherche</option>
            <option value="DEPARTMENT">Département</option>
            <option value="FACULTY">Faculté</option>
            <option value="RECTORATE">Rectorat</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Format *</label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="IN_PERSON">Présentiel</option>
            <option value="HYBRID">Hybride (Présentiel + Visio)</option>
            <option value="ONLINE">En ligne</option>
          </select>
        </div>

        {organizingEntityType !== "RECTORATE" && (
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Faculté</label>
            <select
              value={facultyId}
              onChange={(e) => {
                const nextFacId = e.target.value;
                setFacultyId(nextFacId);
                const fac = faculties.find((f) => f.id === nextFacId);
                setDepartmentId(fac?.departments[0]?.id || "");
                setLaboratoryId(fac?.laboratories[0]?.id || "");
              }}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">-- Sélectionner --</option>
              {faculties.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {f.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {(organizingEntityType === "DEPARTMENT" || organizingEntityType === "LAB") && (
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Département</label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">-- Sélectionner --</option>
              {(selectedFaculty?.departments || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {organizingEntityType === "LAB" && (
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Laboratoire</label>
            <select
              value={laboratoryId}
              onChange={(e) => setLaboratoryId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">-- Sélectionner --</option>
              {(selectedFaculty?.laboratories || []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        )}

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
            Date limite de soumission (RG-05)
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

        {format !== "ONLINE" && (
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              Salle (Entité ou R13 — RG-04)
            </label>
            <select
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">-- Aucune salle présélectionnée --</option>
              {rooms.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name} ({r.capacity} pl. • {r.isR13 ? "R13" : "Entité"})
                  {!r.available ? " [OCCUPÉE]" : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Capacité max en présentiel
          </label>
          <input
            type="number"
            min="1"
            value={capacityInPerson}
            onChange={(e) => setCapacityInPerson(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Évaluateurs par soumission (RG-06)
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

        <div className="md:col-span-2">
          <label className="mb-2 block text-sm font-semibold text-slate-800">
            Image de la manifestation
          </label>
          <EventImageSelector
            initialImageSrc={null}
            selection={imageSelection}
            onChange={setImageSelection}
          />
        </div>
      </div>

      {/* Budget prévisionnel par poste */}
      <div className="border-t border-slate-200 pt-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Budget prévisionnel par poste (DZD)</h2>
            <p className="text-xs text-slate-600">
              Total calculé : <strong>{estimatedBudget.toLocaleString("fr-FR")} DZD</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBudgetBreakdown([...budgetBreakdown, { label: "", amount: 0 }])}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter un poste
          </button>
        </div>
        <div className="space-y-2">
          {budgetBreakdown.map((item, idx) => (
            <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center">
              <input
                type="text"
                placeholder="Intitulé du poste (ex: Hébergement invités)"
                value={item.label}
                onChange={(e) => {
                  const next = [...budgetBreakdown];
                  next[idx].label = e.target.value;
                  setBudgetBreakdown(next);
                }}
                className="sm:col-span-8 px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="number"
                min="0"
                placeholder="Montant (DZD)"
                value={item.amount}
                onChange={(e) => {
                  const next = [...budgetBreakdown];
                  next[idx].amount = Number(e.target.value);
                  setBudgetBreakdown(next);
                }}
                className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              {budgetBreakdown.length > 1 && (
                <button
                  type="button"
                  onClick={() => setBudgetBreakdown(budgetBreakdown.filter((_, i) => i !== idx))}
                  className="sm:col-span-1 p-2 text-[#C8252C] hover:bg-rose-50 rounded-lg cursor-pointer justify-self-end"
                  aria-label="Supprimer ce poste budgétaire"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Tarifs différenciés présentiel / en ligne */}
      <div className="border-t border-slate-200 pt-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Tarifs d&apos;inscription (DZD) — Présentiel &amp; En ligne</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Communicant (Présentiel)</label>
            <input type="number" min="0" value={feePresenter} onChange={(e) => setFeePresenter(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Auditeur (Présentiel)</label>
            <input type="number" min="0" value={feeListener} onChange={(e) => setFeeListener(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Étudiant (Présentiel)</label>
            <input type="number" min="0" value={feeStudent} onChange={(e) => setFeeStudent(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Communicant (En ligne)</label>
            <input type="number" min="0" value={feePresenterOnline} onChange={(e) => setFeePresenterOnline(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Auditeur (En ligne)</label>
            <input type="number" min="0" value={feeListenerOnline} onChange={(e) => setFeeListenerOnline(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Étudiant (En ligne)</label>
            <input type="number" min="0" value={feeStudentOnline} onChange={(e) => setFeeStudentOnline(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
        </div>
      </div>

      {/* Thèmes scientifiques */}
      <div className="border-t border-slate-200 pt-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900">Thèmes scientifiques</h2>
          <button
            type="button"
            onClick={() => setThemes([...themes, { title: "", description: "" }])}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter un thème
          </button>
        </div>

        <div className="space-y-3">
          {themes.map((th, idx) => (
            <div key={idx} className="grid sm:grid-cols-12 gap-2 items-start">
              <input
                type="text"
                placeholder={`Thème ${idx + 1} (ex: Sécurité des réseaux)`}
                value={th.title}
                onChange={(e) => {
                  const next = [...themes];
                  next[idx].title = e.target.value;
                  setThemes(next);
                }}
                className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="text"
                placeholder="Description courte (optionnel)"
                value={th.description}
                onChange={(e) => {
                  const next = [...themes];
                  next[idx].description = e.target.value;
                  setThemes(next);
                }}
                className="sm:col-span-6 px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              {themes.length > 1 && (
                <button
                  type="button"
                  onClick={() => setThemes(themes.filter((_, i) => i !== idx))}
                  className="sm:col-span-1 p-2 text-[#C8252C] hover:bg-rose-50 rounded-lg cursor-pointer"
                  aria-label="Supprimer le thème"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200">
        <button
          type="button"
          disabled={loading}
          onClick={() => submitForm("draft")}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          Enregistrer en brouillon
        </button>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00843D] hover:bg-[#00662F] disabled:opacity-60 text-white text-sm font-semibold shadow-sm cursor-pointer"
        >
          <Send className="w-4 h-4" />
          Soumettre pour validation
        </button>
      </div>
    </form>
  );
}
