"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Lock, Mail, UserPlus, LogIn, Sparkles, ArrowLeft } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { TRANSLATIONS } from "@/lib/i18n";

const DEMO_ACCOUNTS = [
  { label: "Organisateur (A2)", email: "organisateur@univ.dz", desc: "Créer & gérer les manifestations" },
  { label: "Directeur de labo (N4)", email: "directeur.labo@univ.dz", desc: "Mêmes droits qu'organisateur" },
  { label: "Doyen de faculté (N2)", email: "doyen@univ.dz", desc: "Validation N2 & Tableau Faculté" },
  { label: "Rectorat (N3)", email: "rectorat@univ.dz", desc: "Validation N3, paramètres & 8 facultés" },
  { label: "Chef de département (N1)", email: "departement@univ.dz", desc: "Création & validation N1/N4" },
  { label: "Personnel ATS (A3)", email: "ats@univ.dz", desc: "Liste inscrits & scan badges" },
  { label: "Trésorier (Comité org.)", email: "tresorier@univ.dz", desc: "Accès paiements & recettes" },
  { label: "Bénévole (Comité org.)", email: "benevole1@univ.dz", desc: "Scan badges jour J" },
  { label: "Président du comité", email: "president@univ.dz", desc: "Dashboard décision & relances" },
  { label: "Évaluateur interne", email: "evaluateur@univ.dz", desc: "Évaluation double-aveugle (USTHB)" },
  { label: "Évaluateur externe", email: "evaluateur.ext@sorbonne.fr", desc: "Membre externe Sorbonne" },
  { label: "Auteur externe", email: "auteur.ext@esi.dz", desc: "Soumission & rapport anonymisé" },
  { label: "Participant / Étudiant (A1)", email: "participant@univ.dz", desc: "Inscription & paiement" },
];

export default function LoginPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const t = TRANSLATIONS[lang];
  const a = t.auth;

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("organisateur@univ.dz");
  const [password, setPassword] = useState("Demo2026!");
  const [name, setName] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [accountType, setAccountType] = useState<"EXTERNAL" | "A1">("EXTERNAL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { name, email, password, affiliation, accountType };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Échec de l'opération.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Erreur réseau. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  }

  async function quickLogin(demoEmail: string) {
    setMode("login");
    setEmail(demoEmail);
    setPassword("Demo2026!");
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail, password: "Demo2026!" }),
      });
      if (res.ok) {
        router.push("/dashboard");
        router.refresh();
      } else {
        const data = await res.json();
        setError(data.error || "Impossible de connecter ce compte démo.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <div className="h-1.5 w-full flex">
        <div className="flex-1 bg-[#00843D]" />
        <div className="flex-1 bg-white" />
        <div className="flex-1 bg-[#C8252C]" />
      </div>

      <div className="flex-1 flex flex-col justify-center py-8 px-4">
        <div className="max-w-5xl w-full mx-auto">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#00843D] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              {a.backHome}
            </Link>
            <LanguageSwitcher />
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Form */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#00843D] shadow-sm p-6 sm:p-8">
              <div className="mb-6 flex items-center gap-3">
                <img
                  src="/logo-ubma-wide.png"
                  alt="Logo Université Badji Mokhtar Annaba"
                  className="h-14 w-auto max-w-[180px] object-contain shrink-0"
                />
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#C8252C]">
                    {t.brandSub}
                  </span>
                  <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
                    {mode === "login" ? a.loginTitle : a.registerTitle}
                  </h1>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {mode === "login" ? a.loginSub : a.registerSub}
                  </p>
                </div>
              </div>

              <div className="flex gap-2 mb-6 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    mode === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                  }`}
                >
                  {a.tabLogin}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setEmail("");
                    setPassword("");
                    setError(null);
                  }}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    mode === "register" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                  }`}
                >
                  {a.tabRegister}
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-lg bg-[#FDF2F2] border border-[#C8252C]/40 text-sm text-[#C8252C] font-medium"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">
                        {a.fullName}
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex: Dr. Samira Mansour"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">
                        {a.affiliation}
                      </label>
                      <input
                        type="text"
                        required
                        value={affiliation}
                        onChange={(e) => setAffiliation(e.target.value)}
                        placeholder="Ex: Université de Constantine 2"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">
                        {a.profile}
                      </label>
                      <select
                        value={accountType}
                        onChange={(e) => setAccountType(e.target.value as "EXTERNAL" | "A1")}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                      >
                        <option value="EXTERNAL">Auteur / Chercheur externe</option>
                        <option value="A1">Participant / Étudiant (A1)</option>
                      </select>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    {a.email}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute start-3.5 top-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full ps-10 pe-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    {a.password}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-3" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full ps-10 pe-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#00843D] hover:bg-[#00662F] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {mode === "login" ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  {loading ? "..." : mode === "login" ? a.submitLogin : a.submitRegister}
                </button>
              </form>
            </div>

            {/* Demo accounts quick access */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#C8252C] shadow-sm p-6">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-5 h-5 text-[#C8252C]" />
                <h2 className="text-lg font-bold text-slate-900">{a.demoTitle}</h2>
              </div>
              <p className="text-xs text-slate-600 mb-4">{a.demoHint}</p>

              <div className="grid sm:grid-cols-2 gap-2.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => quickLogin(acc.email)}
                    className="text-start p-3 rounded-xl border border-slate-200 hover:border-[#00843D] hover:bg-[#EBF7F0]/50 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold text-slate-900">{acc.label}</p>
                    <p className="text-[11px] font-mono text-[#00843D] truncate">{acc.email}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">{acc.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
