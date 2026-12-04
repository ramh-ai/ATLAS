"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CreditCard, ShieldCheck, Building2 } from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export function RegisterEventClient({
  event,
  remainingAccommodation,
  defaultUser,
}: {
  event: {
    id: string;
    slug: string;
    title: string;
    startDate: string;
    endDate: string;
    venue: string;
    feePresenter: number;
    feeListener: number;
    feeStudent: number;
    accommodationQuota: number;
  };
  remainingAccommodation: number;
  defaultUser: {
    name: string;
    email: string;
    affiliation: string;
    globalRole: string;
  } | null;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(defaultUser?.name ?? "");
  const [email, setEmail] = useState(defaultUser?.email ?? "");
  const [affiliation, setAffiliation] = useState(defaultUser?.affiliation ?? "");
  const [category, setCategory] = useState<"PRESENTER" | "LISTENER" | "STUDENT">(
    defaultUser?.globalRole === "A1" ? "STUDENT" : "LISTENER"
  );
  const [gateway, setGateway] = useState<"SATIM" | "CIB" | "DAHABIA">("SATIM");
  const [accommodationRequested, setAccommodationRequested] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const feeMap = {
    PRESENTER: event.feePresenter,
    LISTENER: event.feeListener,
    STUDENT: event.feeStudent,
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const regRes = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          fullName,
          email,
          affiliation,
          category,
          accommodationRequested,
        }),
      });
      const regData = await regRes.json();
      if (!regRes.ok) {
        setError(regData.error || "Erreur lors de l'inscription.");
        return;
      }

      const payRes = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationId: regData.registration.id,
          gateway,
        }),
      });
      const payData = await payRes.json();
      if (!payRes.ok) {
        setError(payData.error || "Impossible d'ouvrir la passerelle de paiement.");
        return;
      }

      if (payData.alreadyPaid) {
        router.push("/registrations");
        return;
      }

      router.push(payData.redirectUrl);
    } catch {
      setError("Erreur réseau.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img src="/logo-ubma.png" alt="Logo UBMA" className="w-9 h-9 object-contain" />
            <Link
              href={`/events/${event.slug}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#00843D] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              Retour à la page de l&apos;événement
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Link href="/registrations" className="text-xs font-semibold text-slate-600 hover:underline">
              Mes inscriptions →
            </Link>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#00843D]">
              Inscription &amp; Paiement • IN01 / IN02
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">{event.title}</h1>
            <p className="text-xs text-slate-600 mt-1">
              {new Date(event.startDate).toLocaleDateString("fr-FR")} –{" "}
              {new Date(event.endDate).toLocaleDateString("fr-FR")} • {event.venue}
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 text-sm text-[#C8252C] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Nom complet *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: Yasmine Brahimi"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">E-mail *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@univ.dz"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">
                  Établissement / Affiliation *
                </label>
                <input
                  type="text"
                  required
                  value={affiliation}
                  onChange={(e) => setAffiliation(e.target.value)}
                  placeholder="Université d'Alger 1"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            {/* Category selector */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                Catégorie d&apos;inscription (tarif appliqué) *
              </label>
              <div className="grid sm:grid-cols-3 gap-3">
                {[
                  { key: "PRESENTER" as const, label: "Communicant", fee: event.feePresenter },
                  { key: "LISTENER" as const, label: "Auditeur", fee: event.feeListener },
                  { key: "STUDENT" as const, label: "Étudiant", fee: event.feeStudent },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setCategory(opt.key)}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      category === opt.key
                        ? "border-[#00843D] bg-[#EBF7F0] ring-1 ring-[#00843D]"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{opt.label}</p>
                    <p className="text-lg font-extrabold text-[#00662F] mt-1">
                      {opt.fee.toLocaleString("fr-FR")} DZD
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Bonus IN07 Accommodation */}
            {event.accommodationQuota > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-[#00843D] shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Hébergement en résidence universitaire (IN07)
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Places restantes : {remainingAccommodation} / {event.accommodationQuota}
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={remainingAccommodation <= 0}
                  checked={accommodationRequested}
                  onChange={(e) => setAccommodationRequested(e.target.checked)}
                  className="w-4 h-4"
                />
              </div>
            )}

            {/* Gateway selector */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                Passerelle de paiement simulée (IN02) *
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {(["SATIM", "CIB", "DAHABIA"] as const).map((gw) => (
                  <button
                    key={gw}
                    type="button"
                    onClick={() => setGateway(gw)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                      gateway === gw
                        ? "border-slate-900 bg-[#00843D] text-white"
                        : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                    }`}
                  >
                    {gw}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#00843D]" />
                Aucune donnée de carte bancaire n&apos;est collectée ni stockée.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              {loading
                ? "Redirection vers la passerelle..."
                : `Continuer vers ${gateway} (${feeMap[category].toLocaleString("fr-FR")} DZD)`}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
