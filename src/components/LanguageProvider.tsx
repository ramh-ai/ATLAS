"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { AppLang } from "@/lib/i18n";

interface LanguageContextValue {
  lang: AppLang;
  setLang: (next: AppLang) => void;
  dir: "ltr" | "rtl";
  theme: "light" | "dark";
  setTheme: (next: "light" | "dark") => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "fr",
  setLang: () => {},
  dir: "ltr",
  theme: "light",
  setTheme: () => {},
});

export function LanguageProvider({
  initialLang = "fr",
  initialTheme = "light",
  children,
}: {
  initialLang?: AppLang;
  initialTheme?: "light" | "dark";
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<AppLang>(initialLang);
  const [theme, setThemeState] = useState<"light" | "dark">(initialTheme);

  useEffect(() => {
    const dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  function setLang(next: AppLang) {
    setLangState(next);
    document.cookie = `pui_lang=${next}; path=/; max-age=31536000; samesite=lax`;
    const dir = next === "ar" ? "rtl" : "ltr";
    document.documentElement.dir = dir;
    document.documentElement.lang = next;
  }

  function setTheme(next: "light" | "dark") {
    setThemeState(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    document.cookie = `pui_theme=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <LanguageContext.Provider
      value={{ lang, setLang, dir: lang === "ar" ? "rtl" : "ltr", theme, setTheme }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
