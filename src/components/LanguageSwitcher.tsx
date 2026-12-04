"use client";

import React from "react";
import { Globe, Moon, Sun } from "lucide-react";
import { useLanguage } from "./LanguageProvider";
import type { AppLang } from "@/lib/i18n";
import { TRANSLATIONS } from "@/lib/i18n";

export function LanguageSwitcher() {
  const { lang, setLang, theme, setTheme } = useLanguage();
  const t = TRANSLATIONS[lang];

  const options: Array<{ code: AppLang; label: string }> = [
    { code: "fr", label: "FR" },
    { code: "en", label: "EN" },
    { code: "ar", label: "AR" },
  ];

  return (
    <div className="flex items-center gap-2">
      <div
        className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
        role="group"
        aria-label="Language switcher"
      >
        <Globe className="mx-1.5 h-3.5 w-3.5 text-[#00843D]" />
        {options.map((opt) => (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLang(opt.code)}
            className={`cursor-pointer rounded-md px-2 py-1 transition-colors ${
              lang === opt.code
                ? "bg-[#00843D] text-white shadow-sm"
                : "text-slate-700 hover:bg-white"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-label={theme === "dark" ? t.themeToLight : t.themeToDark}
        aria-pressed={theme === "dark"}
        title={theme === "dark" ? t.themeToLight : t.themeToDark}
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100"
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
    </div>
  );
}
