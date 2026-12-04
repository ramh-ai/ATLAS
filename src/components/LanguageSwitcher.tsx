"use client";

import React from "react";
import { Globe } from "lucide-react";
import { useLanguage } from "./LanguageProvider";
import type { AppLang } from "@/lib/i18n";

export function LanguageSwitcher() {
  const { lang, setLang } = useLanguage();

  const options: Array<{ code: AppLang; label: string }> = [
    { code: "fr", label: "FR" },
    { code: "en", label: "EN" },
    { code: "ar", label: "AR" },
  ];

  return (
    <div
      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
      role="group"
      aria-label="Language switcher"
    >
      <Globe className="w-3.5 h-3.5 text-[#00843D] mx-1.5" />
      {options.map((opt) => (
        <button
          key={opt.code}
          type="button"
          onClick={() => setLang(opt.code)}
          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
            lang === opt.code
              ? "bg-[#00843D] text-white shadow-sm"
              : "text-slate-700 hover:bg-white"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
