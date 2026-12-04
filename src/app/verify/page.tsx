"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, Search, ArrowLeft } from "lucide-react";

export default function VerifyLookupPage() {
  const router = useRouter();
  const [code, setCode] = useState("");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    router.push(`/verify/${encodeURIComponent(code.trim())}`);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-5">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00843D] hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" />
          Accueil plateforme
        </Link>

        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#00662F] flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Vérification publique QR</h1>
            <p className="text-xs text-slate-600">
              Contrôle d&apos;authenticité des attestations, badges et reçus PUI-R6.
            </p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            Code de vérification
          </label>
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
            Vérifier l&apos;authenticité
          </button>
        </form>
      </div>
    </div>
  );
}
