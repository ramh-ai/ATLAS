"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { AppLang } from "@/lib/i18n";

interface LanguageContextValue {
  lang: AppLang;
  setLang: (next: AppLang) => void;
  dir: "ltr" | "rtl";
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "fr",
  setLang: () => {},
  dir: "ltr",
});

export function LanguageProvider({
  initialLang = "fr",
  children,
}: {
  initialLang?: AppLang;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<AppLang>(initialLang);

  useEffect(() => {
    const dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
  }, [lang]);

  function setLang(next: AppLang) {
    setLangState(next);
    document.cookie = `pui_lang=${next}; path=/; max-age=31536000; samesite=lax`;
    const dir = next === "ar" ? "rtl" : "ltr";
    document.documentElement.dir = dir;
    document.documentElement.lang = next;
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang, dir: lang === "ar" ? "rtl" : "ltr" }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
