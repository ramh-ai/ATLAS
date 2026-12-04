import React from "react";
import { CheckCircle2, Clock, Circle } from "lucide-react";

export interface TimelineStep {
  label: string;
  description?: string;
  state: "done" | "current" | "upcoming" | "refused";
  timestamp?: string | Date | null;
}

export function WorkflowTimeline({
  title,
  steps,
}: {
  title: string;
  steps: TimelineStep[];
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-4">{title}</h3>
      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {steps.map((step, idx) => {
          const isDone = step.state === "done";
          const isCurrent = step.state === "current";
          const isRefused = step.state === "refused";
          return (
            <li
              key={idx}
              className={`p-3.5 rounded-xl border ${
                isDone
                  ? "bg-[#EBF7F0] border-[#00843D]/40"
                  : isRefused
                    ? "bg-[#FDF2F2] border-[#C8252C]"
                    : isCurrent
                      ? "bg-white border-[#C8252C] ring-1 ring-[#C8252C]"
                      : "bg-white border-slate-200"
              }`}
            >
              <div className="flex items-center gap-2">
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-[#00843D] shrink-0" />
                ) : isCurrent || isRefused ? (
                  <Clock className="w-4 h-4 shrink-0 text-[#C8252C]" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="text-xs font-bold text-slate-900">
                  {idx + 1}. {step.label}
                </span>
              </div>
              {step.description && (
                <p className="text-xs text-slate-700 mt-1.5 leading-snug">{step.description}</p>
              )}
              <p className="text-[11px] font-mono text-slate-500 mt-2">
                {step.timestamp
                  ? new Date(step.timestamp).toLocaleString("fr-FR")
                  : isCurrent
                    ? "En cours"
                    : isRefused
                      ? "Refusé"
                      : "À venir"}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
