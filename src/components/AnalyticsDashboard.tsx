/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useMemo, useState } from "react";
import { AppShell, type ShellUser } from "./AppShell";
import {
  Download,
  Printer,
  RotateCcw,
  Search,
  TrendingUp,
  Users,
  WalletCards,
  AlertTriangle,
} from "lucide-react";

type AnalyticsData = {
  financialEvents: any[];
  attendanceEvents: any[];
  months: any[];
  categoryTotals: Array<{ category: string; amount: number }>;
  facultyTotals: any[];
  financialTotals: any;
  attendanceTotals: any;
  filterOptions: {
    faculties: any[];
    departments: any[];
    laboratories: any[];
  };
};

function money(value: number) {
  return new Intl.NumberFormat("fr-DZ", { maximumFractionDigits: 0 }).format(value);
}

function BarList({ items, labelKey = "label", valueKey = "value", color = "#00843D" }: {
  items: any[];
  labelKey?: string;
  valueKey?: string;
  color?: string;
}) {
  const max = Math.max(...items.map((item) => Math.abs(Number(item[valueKey]) || 0)), 1);
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <button
          key={`${item[labelKey]}-${index}`}
          type="button"
          className="w-full text-left"
          title={`${item[labelKey]}: ${item[valueKey]}`}
        >
          <div className="flex justify-between text-xs mb-1 gap-3">
            <span className="text-slate-700 truncate">{item[labelKey]}</span>
            <span className="font-semibold text-slate-900 shrink-0">{item[valueKey]}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{ width: `${(Math.abs(Number(item[valueKey]) || 0) / max) * 100}%`, background: color }}
            />
          </div>
        </button>
      ))}
    </div>
  );
}

function LineChart({ data, firstKey, secondKey, firstLabel, secondLabel }: {
  data: any[];
  firstKey: string;
  secondKey: string;
  firstLabel: string;
  secondLabel: string;
}) {
  const width = 700;
  const height = 220;
  const pad = 24;
  const max = Math.max(...data.flatMap((item) => [Number(item[firstKey]) || 0, Number(item[secondKey]) || 0]), 1);
  const point = (value: number, index: number) =>
    `${pad + (index * (width - pad * 2)) / Math.max(data.length - 1, 1)},${height - pad - ((value / max) * (height - pad * 2))}`;
  const first = data.map((item, index) => point(Number(item[firstKey]) || 0, index)).join(" ");
  const second = data.map((item, index) => point(Number(item[secondKey]) || 0, index)).join(" ");
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56" role="img" aria-label={`${firstLabel} / ${secondLabel}`}>
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
          <line key={ratio} x1={pad} x2={width - pad} y1={height - pad - ratio * (height - pad * 2)} y2={height - pad - ratio * (height - pad * 2)} stroke="#e2e8f0" />
        ))}
        <polyline points={first} fill="none" stroke="#2563eb" strokeWidth="3" />
        <polyline points={second} fill="none" stroke="#00843D" strokeWidth="3" />
        {data.map((item, index) => (
          <text key={item.month} x={pad + (index * (width - pad * 2)) / Math.max(data.length - 1, 1)} y={height - 5} textAnchor="middle" className="fill-slate-500 text-[10px]">
            {item.month}
          </text>
        ))}
      </svg>
      <div className="flex gap-4 text-xs text-slate-600">
        <span><i className="inline-block w-3 h-3 rounded-full bg-blue-600 mr-1" />{firstLabel}</span>
        <span><i className="inline-block w-3 h-3 rounded-full bg-[#00843D] mr-1" />{secondLabel}</span>
      </div>
    </div>
  );
}

export function AnalyticsDashboard({
  user,
  mode,
  initialData,
}: {
  user: ShellUser;
  mode: "financial" | "attendance";
  initialData: AnalyticsData;
}) {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    year: "",
    month: "",
    eventId: "",
    facultyId: "",
    departmentId: "",
    laboratoryId: "",
    type: "",
    format: "",
    search: "",
  });
  const [expense, setExpense] = useState({
    eventId: "",
    category: "OTHER",
    description: "",
    estimatedAmount: "",
    actualAmount: "",
    expenseDate: new Date().toISOString().slice(0, 10),
    supportingDocument: "",
  });
  const [expenseMessage, setExpenseMessage] = useState("");

  const title = mode === "financial"
    ? "Financial Overview – Estimated vs. Actual Budget"
    : "Registration & Attendance Overview";

  async function applyFilters(nextFilters = filters) {
    setLoading(true);
    const params = new URLSearchParams();
    Object.entries(nextFilters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    try {
      const response = await fetch(`/api/analytics?${params.toString()}`);
      if (response.ok) setData(await response.json());
    } finally {
      setLoading(false);
    }
  }

  function updateFilter(key: keyof typeof filters, value: string) {
    const next = { ...filters, [key]: value };
    if (key === "facultyId") {
      next.departmentId = "";
      next.laboratoryId = "";
    }
    if (key === "departmentId") next.laboratoryId = "";
    setFilters(next);
  }

  function resetFilters() {
    const empty = {
      year: "",
      month: "",
      eventId: "",
      facultyId: "",
      departmentId: "",
      laboratoryId: "",
      type: "",
      format: "",
      search: "",
    };
    setFilters(empty);
    applyFilters(empty);
  }

  function exportCsv() {
    const rows = mode === "financial" ? data.financialEvents : data.attendanceEvents;
    const headers = mode === "financial"
      ? ["Événement", "Type", "Budget estimé", "Dépense réelle", "Revenu", "Écart"]
      : ["Événement", "Type", "Inscriptions", "Confirmées", "Présents", "Absents", "Taux"];
    const body = rows.map((row) => mode === "financial"
      ? [row.title, row.type, row.estimatedBudget, row.actualExpenditure ?? "", row.revenue, row.variance ?? ""]
      : [row.title, row.type, row.registered, row.confirmed, row.attended, row.absent, `${row.attendanceRate}%`]);
    const csv = [headers, ...body].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${mode}-analytics.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function saveExpense(event: React.FormEvent) {
    event.preventDefault();
    if (!expense.eventId) {
      setExpenseMessage("Sélectionnez une manifestation.");
      return;
    }
    const response = await fetch(`/api/events/${expense.eventId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: expense.category,
        description: expense.description,
        estimatedAmount: Number(expense.estimatedAmount),
        actualAmount: expense.actualAmount === "" ? null : Number(expense.actualAmount),
        expenseDate: new Date(`${expense.expenseDate}T12:00:00.000Z`).toISOString(),
        supportingDocument: expense.supportingDocument || undefined,
      }),
    });
    if (response.ok) {
      setExpenseMessage("Dépense enregistrée.");
      applyFilters();
    } else {
      const result = await response.json();
      setExpenseMessage(result.error || "Impossible d'enregistrer la dépense.");
    }
  }

  const departments = useMemo(
    () => data.filterOptions.departments.filter((department) =>
      !filters.facultyId || department.facultyId === filters.facultyId),
    [data.filterOptions.departments, filters.facultyId]
  );
  const laboratories = useMemo(
    () => data.filterOptions.laboratories.filter((laboratory) =>
      (!filters.facultyId || laboratory.facultyId === filters.facultyId) &&
      (!filters.departmentId || laboratory.departmentId === filters.departmentId)),
    [data.filterOptions.laboratories, filters.facultyId, filters.departmentId]
  );

  const financial = data.financialTotals;
  const attendance = data.attendanceTotals;

  return (
    <AppShell user={user} title={title} subtitle="Statistiques en temps réel issues de la base PUI-R6">
      <div className="space-y-6 print:space-y-4">
        <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select value={filters.year} onChange={(e) => updateFilter("year", e.target.value)} className="analytics-select" aria-label="Année">
              <option value="">Toutes les années</option>
              {[2024, 2025, 2026, 2027].map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
            <select value={filters.month} onChange={(e) => updateFilter("month", e.target.value)} className="analytics-select" aria-label="Mois">
              <option value="">Tous les mois</option>
              {["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"].map((month, index) => (
                <option key={month} value={index + 1}>{month}</option>
              ))}
            </select>
            <select value={filters.facultyId} onChange={(e) => updateFilter("facultyId", e.target.value)} className="analytics-select" aria-label="Faculté">
              <option value="">Toutes les facultés</option>
              {data.filterOptions.faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
            </select>
            <select value={filters.departmentId} onChange={(e) => updateFilter("departmentId", e.target.value)} className="analytics-select" aria-label="Département">
              <option value="">Tous les départements</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
            <select value={filters.laboratoryId} onChange={(e) => updateFilter("laboratoryId", e.target.value)} className="analytics-select" aria-label="Laboratoire">
              <option value="">Tous les laboratoires</option>
              {laboratories.map((laboratory) => <option key={laboratory.id} value={laboratory.id}>{laboratory.name}</option>)}
            </select>
            <select value={filters.eventId} onChange={(e) => updateFilter("eventId", e.target.value)} className="analytics-select" aria-label="Manifestation">
              <option value="">Toutes les manifestations</option>
              {[...(mode === "financial" ? data.financialEvents : data.attendanceEvents)].map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
            </select>
            <select value={filters.type} onChange={(e) => updateFilter("type", e.target.value)} className="analytics-select" aria-label="Type">
              <option value="">Tous les types</option>
              {["INTERNATIONAL_CONF","NATIONAL_CONF","INTERNATIONAL_COLLOQUIUM","NATIONAL_COLLOQUIUM","THEMATIC_SCHOOL","STUDY_DAY","SEMINAR","WORKSHOP","DOCTORAL_DAY","ROUND_TABLE"].map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
            <select value={filters.format} onChange={(e) => updateFilter("format", e.target.value)} className="analytics-select" aria-label="Format">
              <option value="">Tous les formats</option>
              <option value="IN_PERSON">Présentiel</option>
              <option value="HYBRID">Hybride</option>
              <option value="ONLINE">En ligne</option>
            </select>
            <label className="relative">
              <Search className="w-4 h-4 absolute start-3 top-2.5 text-slate-400" />
              <input value={filters.search} onChange={(e) => updateFilter("search", e.target.value)} className="analytics-select ps-9" placeholder="Rechercher une manifestation" />
            </label>
            <button type="button" onClick={() => applyFilters()} disabled={loading} className="px-4 py-2 rounded-lg bg-[#00843D] text-white text-sm font-semibold disabled:opacity-50">
              {loading ? "Chargement…" : "Appliquer"}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap justify-end gap-2 print:hidden">
            <button type="button" onClick={resetFilters} className="analytics-action"><RotateCcw className="w-4 h-4" />Réinitialiser</button>
            <button type="button" onClick={exportCsv} className="analytics-action"><Download className="w-4 h-4" />CSV</button>
            <button type="button" onClick={() => window.print()} className="analytics-action"><Printer className="w-4 h-4" />PDF / Impression</button>
          </div>
        </section>

        {mode === "financial" ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Kpi title="Budget estimé" value={`${money(financial.estimated)} DZD`} icon={<WalletCards />} />
              <Kpi title="Dépense réelle" value={financial.eventCount > 0 ? `${money(financial.actual)} DZD` : "Aucune donnée"} icon={<TrendingUp />} />
              <Kpi title="Revenu total" value={`${money(financial.revenue)} DZD`} icon={<Users />} />
              <Kpi title="Taux d’exécution" value={`${financial.executionRate}%`} warning={financial.executionRate > 100} icon={<AlertTriangle />} />
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ChartCard title="Budget estimé vs dépense réelle">
                <LineChart data={data.months} firstKey="estimated" secondKey="actual" firstLabel="Estimé" secondLabel="Réel" />
              </ChartCard>
              <ChartCard title="Revenu vs dépense mensuels">
                <BarList items={data.months.map((item) => ({ label: item.month, value: `${money(item.revenue)} / ${money(item.actual)} DZD` }))} />
              </ChartCard>
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ChartCard title="Répartition des dépenses">
                {data.categoryTotals.length ? <BarList items={data.categoryTotals.map((item) => ({ label: item.category, value: `${money(item.amount)} DZD` }))} /> : <EmptyState />}
              </ChartCard>
              <ChartCard title="Écart budgétaire par manifestation">
                <BarList items={data.financialEvents.map((event) => ({ label: event.title, value: event.variance === null ? "Non enregistré" : `${money(event.variance)} DZD` }))} color="#F97316" />
              </ChartCard>
            </div>
            <section className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
              <h2 className="font-bold mb-4">Comparaison financière des manifestations</h2>
              <table className="w-full text-sm min-w-[900px]">
                <thead className="bg-slate-50 text-slate-600"><tr>{["Manifestation","Date","Estimé","Réel","Restant","Écart","Exécution","Revenu"].map((header) => <th key={header} className="p-3 text-left">{header}</th>)}</tr></thead>
                <tbody className="divide-y">
                  {data.financialEvents.map((event) => (
                    <tr key={event.id}>
                      <td className="p-3 font-semibold">{event.title}</td><td className="p-3">{new Date(event.date).toLocaleDateString("fr-FR")}</td>
                      <td className="p-3">{money(event.estimatedBudget)} DZD</td>
                      <td className="p-3">{event.actualExpenditure === null ? "Non enregistré" : `${money(event.actualExpenditure)} DZD`}</td>
                      <td className="p-3">{event.remaining === null ? "Non enregistré" : `${money(event.remaining)} DZD`}</td>
                      <td className={event.variance !== null && event.variance > 0 ? "p-3 text-orange-700" : "p-3"}>{event.variance === null ? "Non enregistré" : `${money(event.variance)} DZD`}</td>
                      <td className="p-3">{event.executionRate === null ? "Non enregistré" : `${event.executionRate}%`}</td>
                      <td className="p-3 text-[#00662F] font-semibold">{money(event.revenue)} DZD</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            {["A2","N1","N2","N3","N4"].includes(user.globalRole) && (
              <section className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="font-bold mb-4">Enregistrer une dépense</h2>
                <form onSubmit={saveExpense} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <select value={expense.eventId} onChange={(e) => setExpense({ ...expense, eventId: e.target.value })} className="analytics-select"><option value="">Manifestation</option>{data.financialEvents.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select>
                  <select value={expense.category} onChange={(e) => setExpense({ ...expense, category: e.target.value })} className="analytics-select">{["TRANSPORTATION","ACCOMMODATION","CATERING","MATERIALS","PRINTING","EQUIPMENT","GUEST_SPEAKERS","OTHER"].map((category) => <option key={category} value={category}>{category}</option>)}</select>
                  <input type="date" value={expense.expenseDate} onChange={(e) => setExpense({ ...expense, expenseDate: e.target.value })} className="analytics-select" />
                  <input type="number" min="0" step="0.01" value={expense.estimatedAmount} onChange={(e) => setExpense({ ...expense, estimatedAmount: e.target.value })} className="analytics-select" placeholder="Montant estimé" />
                  <input type="number" min="0" step="0.01" value={expense.actualAmount} onChange={(e) => setExpense({ ...expense, actualAmount: e.target.value })} className="analytics-select" placeholder="Montant réel (optionnel)" />
                  <input value={expense.supportingDocument} onChange={(e) => setExpense({ ...expense, supportingDocument: e.target.value })} className="analytics-select" placeholder="Document justificatif" />
                  <textarea value={expense.description} onChange={(e) => setExpense({ ...expense, description: e.target.value })} className="analytics-select md:col-span-3" placeholder="Description" />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#00843D] text-white text-sm font-semibold md:col-span-3">Enregistrer</button>
                  {expenseMessage && <p className="text-sm text-slate-600 md:col-span-3">{expenseMessage}</p>}
                </form>
              </section>
            )}
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Kpi title="Inscriptions" value={attendance.registered} icon={<Users />} />
              <Kpi title="Présents réels" value={attendance.attended} icon={<TrendingUp />} />
              <Kpi title="Absents" value={attendance.absent} warning={attendance.attendanceRate < 70} icon={<AlertTriangle />} />
              <Kpi title="Taux de présence" value={`${attendance.attendanceRate}%`} warning={attendance.attendanceRate < 70} icon={<Users />} />
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ChartCard title="Inscriptions vs présences">
                <LineChart data={data.months} firstKey="registered" secondKey="attended" firstLabel="Inscriptions" secondLabel="Présents" />
              </ChartCard>
              <ChartCard title="Tendance mensuelle de présence">
                <BarList items={data.months.map((item) => ({ label: item.month, value: `${item.attendanceRate}%` }))} color="#2563eb" />
              </ChartCard>
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <ChartCard title="Présence par catégorie">
                <BarList items={aggregateCategory(data.attendanceEvents).map((item) => ({ label: item.category, value: `${item.attended} / ${item.registered}` }))} />
              </ChartCard>
              <ChartCard title="Présentiel vs en ligne">
                <BarList items={aggregateModes(data.attendanceEvents).map((item) => ({ label: item.mode, value: `${item.attended} présents / ${item.registered} inscrits` }))} color="#2563eb" />
              </ChartCard>
            </div>
            <section className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
              <h2 className="font-bold mb-4">Comparaison par manifestation</h2>
              <table className="w-full text-sm min-w-[850px]">
                <thead className="bg-slate-50 text-slate-600"><tr>{["Manifestation","Inscrits","Confirmés","Payés","Présents","Absents","Taux","Format"].map((header) => <th key={header} className="p-3 text-left">{header}</th>)}</tr></thead>
                <tbody className="divide-y">
                  {data.attendanceEvents.map((event) => (
                    <tr key={event.id}>
                      <td className="p-3 font-semibold">{event.title}</td><td className="p-3">{event.registered}</td><td className="p-3">{event.confirmed}</td><td className="p-3">{event.paid}</td><td className="p-3 text-[#00662F] font-semibold">{event.attended}</td><td className="p-3">{event.absent}</td><td className="p-3">{event.attendanceRate}%</td><td className="p-3">{event.format}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
      <style jsx global>{`
        .analytics-select { width: 100%; border: 1px solid #cbd5e1; border-radius: 0.5rem; background: white; padding: 0.55rem 0.75rem; font-size: 0.875rem; color: #334155; }
        .analytics-action { display: inline-flex; align-items: center; gap: 0.4rem; border: 1px solid #cbd5e1; border-radius: 0.5rem; background: white; padding: 0.45rem 0.75rem; font-size: 0.75rem; font-weight: 600; color: #334155; }
        @media print { aside, .print\\:hidden { display: none !important; } body { background: white !important; } }
      `}</style>
    </AppShell>
  );
}

function Kpi({ title, value, icon, warning = false }: { title: string; value: React.ReactNode; icon: React.ReactNode; warning?: boolean }) {
  return (
    <div className={`bg-white p-5 rounded-xl border shadow-sm ${warning ? "border-[#F97316]/60" : "border-slate-200"}`}>
      <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase"><span>{title}</span><span className={warning ? "text-orange-600" : "text-[#00843D]"}>{icon}</span></div>
      <p className="text-2xl font-extrabold text-slate-900 mt-3">{value}</p>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm"><h2 className="text-sm font-bold text-slate-900 mb-4">{title}</h2>{children}</section>;
}

function EmptyState() {
  return <p className="text-sm text-slate-500 py-8 text-center">Aucune donnée enregistrée.</p>;
}

function aggregateCategory(events: any[]) {
  const totals = new Map<string, { category: string; registered: number; attended: number }>();
  for (const event of events) {
    for (const category of event.categories || []) {
      const current = totals.get(category.category) || { category: category.category, registered: 0, attended: 0 };
      current.registered += category.registered;
      current.attended += category.attended;
      totals.set(category.category, current);
    }
  }
  return Array.from(totals.values());
}

function aggregateModes(events: any[]) {
  const totals = new Map<string, { mode: string; registered: number; attended: number }>();
  for (const event of events) {
    for (const mode of event.modes || []) {
      const current = totals.get(mode.mode) || { mode: mode.mode, registered: 0, attended: 0 };
      current.registered += mode.registered;
      current.attended += mode.attended;
      totals.set(mode.mode, current);
    }
  }
  return Array.from(totals.values());
}
