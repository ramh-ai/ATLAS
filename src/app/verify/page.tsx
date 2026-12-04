"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, Search, ArrowLeft } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { TRANSLATIONS } from "@/lib/i18n";

export default function VerifyLookupPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const v = TRANSLATIONS[lang].verifyPage;
  const [code, setCode] = useState("");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    router.push(`/verify/${encodeURIComponent(code.trim())}`);
  }

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <div className="h-1.5 w-full flex">
        <div className="flex-1 bg-[#00843D]" />
        <div className="flex-1 bg-white" />
        <div className="flex-1 bg-[#C8252C]" />
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#00843D] shadow-sm p-8 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00843D] hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              {v.backHome}
            </Link>
            <LanguageSwitcher />
          </div>

          <div className="flex items-center gap-3">
            <img src="/logo-ubma.png" alt="Logo UBMA" className="w-12 h-12 object-contain shrink-0" />
            <div>
              <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#00843D]" />
                {v.title}
              </h1>
              <p className="text-xs text-slate-600">{v.subtitle}</p>
            </div>
          </div>

          <form onSubmit={handleSearch} className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700">{v.codeLabel}</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Ex: CERT-CIISD-20-XXXXX ou BDG-CIISD26-001"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
            />
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              {v.searchBtn}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
