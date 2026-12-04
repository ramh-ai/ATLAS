"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Lock, Mail, UserPlus, LogIn, Sparkles, ArrowLeft } from "lucide-react";

const DEMO_ACCOUNTS = [
  { label: "Organisateur (A2)", email: "organisateur@univ.dz", desc: "Créer & gérer les manifestations" },
  { label: "Directeur de labo (N4)", email: "directeur.labo@univ.dz", desc: "Mêmes droits qu'organisateur" },
  { label: "Doyen de faculté (N2)", email: "doyen@univ.dz", desc: "1ère validation (N2)" },
  { label: "Rectorat (N3)", email: "rectorat@univ.dz", desc: "Validation finale, budget & code" },
  { label: "Département (N1)", email: "departement@univ.dz", desc: "Consultation lecture seule" },
  { label: "Personnel ATS (A3)", email: "ats@univ.dz", desc: "Liste inscrits & scan badges" },
  { label: "Président du comité", email: "president@univ.dz", desc: "Dashboard décision & relances" },
  { label: "Évaluateur interne", email: "evaluateur@univ.dz", desc: "Évaluation double-aveugle (USTHB)" },
  { label: "Évaluateur externe", email: "evaluateur.ext@sorbonne.fr", desc: "Membre externe Sorbonne" },
  { label: "Auteur externe", email: "auteur.ext@esi.dz", desc: "Soumission & rapport anonymisé" },
  { label: "Participant / Étudiant (A1)", email: "participant@univ.dz", desc: "Inscription & paiement" },
];

export default function LoginPage() {
  const router = useRouter();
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
    <div className="min-h-screen bg-white flex flex-col justify-center py-10 px-4">
      <div className="max-w-5xl w-full mx-auto">
        <div className="mb-6">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#00843D] hover:underline">
            <ArrowLeft className="w-4 h-4" />
            Retour à l’accueil
          </Link>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Form */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#00843D] shadow-sm p-6 sm:p-8">
            <div className="mb-6">
              <span className="text-xs font-bold uppercase tracking-wider text-[#C8252C]">
                PUI – R6 Manifestations scientifiques
              </span>
              <h1 className="text-2xl font-bold text-slate-900 mt-1">
                {mode === "login" ? "Connexion à votre espace" : "Créer un compte"}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                {mode === "login"
                  ? "Authentification sécurisée par session JWT et RBAC serveur."
                  : "Pour auteurs externes ou participants souhaitant soumettre ou s’inscrire."}
              </p>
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
                Connexion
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
                Inscription externe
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
                      Nom complet
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex: Dr. Samira Mansour"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Établissement / Affiliation
                    </label>
                    <input
                      type="text"
                      required
                      value={affiliation}
                      onChange={(e) => setAffiliation(e.target.value)}
                      placeholder="Ex: Université de Constantine 2"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Profil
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
                  Adresse e-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#00843D] hover:bg-[#00662F] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {mode === "login" ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                {loading
                  ? "Traitement..."
                  : mode === "login"
                    ? "Se connecter"
                    : "Créer mon compte"}
              </button>
            </form>
          </div>

          {/* Demo accounts quick access */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#C8252C] shadow-sm p-6">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-5 h-5 text-[#C8252C]" />
              <h2 className="text-lg font-bold text-slate-900">Comptes de démonstration</h2>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Mot de passe commun : <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">Demo2026!</code> — Cliquez sur un rôle pour vous connecter instantanément.
            </p>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin(acc.email)}
                  className="text-left p-3 rounded-xl border border-slate-200 hover:border-[#00843D] hover:bg-[#EBF7F0]/50 transition-colors cursor-pointer"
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
  );
}
