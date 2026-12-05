"use client";

import React, { useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { TRANSLATIONS } from "@/lib/i18n";

type InterestType = "EVENT" | "SUBMISSION";

export function InterestToggle({
  type,
  itemId,
  initiallySaved,
  onSavedChange,
}: {
  type: InterestType;
  itemId: string;
  initiallySaved: boolean;
  onSavedChange?: (saved: boolean) => void;
}) {
  const { lang } = useLanguage();
  const t = TRANSLATIONS[lang].interests;
  const [saved, setSaved] = useState(initiallySaved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = saved
    ? type === "EVENT"
      ? t.removeEvent
      : t.removeSubmission
    : type === "EVENT"
      ? t.saveEvent
      : t.saveSubmission;

  async function toggleInterest() {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/interests", {
        method: saved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, itemId }),
      });
      const result: { saved?: boolean; error?: string } = await response.json();
      if (!response.ok) {
        throw new Error(result.error || t.requestFailed);
      }

      const nextSaved = result.saved === true;
      setSaved(nextSaved);
      onSavedChange?.(nextSaved);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t.requestFailed);
    } finally {
      setSaving(false);
    }
  }

  const Icon = saved ? BookmarkCheck : Bookmark;

  return (
    <div className="flex flex-col items-start">
      <button
        type="button"
        aria-label={label}
        aria-pressed={saved}
        disabled={saving}
        onClick={toggleInterest}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${
          saved
            ? "border-[#00843D]/40 bg-[#EBF7F0] text-[#00662F]"
            : "border-slate-200 bg-white text-slate-700 hover:border-[#00843D]/50 hover:text-[#00662F]"
        }`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" />
        {saving ? t.saving : label}
      </button>
      {error && (
        <p role="alert" className="mt-1 max-w-48 text-[11px] text-[#A31B21]">
          {error}
        </p>
      )}
    </div>
  );
}
