"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, XCircle, WifiOff, ShieldCheck, RefreshCw } from "lucide-react";

export function MockGatewayClient({
  transaction,
}: {
  transaction: {
    id: string;
    gateway: "SATIM" | "CIB" | "DAHABIA";
    amount: number;
    status: string;
    idempotencyKey: string;
    registration: {
      id: string;
      fullName: string;
      email: string;
      category: string;
      paymentStatus: string;
      event: { slug: string; title: string };
    };
  };
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(
    transaction.registration.paymentStatus === "PAID" ? "SUCCEEDED" : null
  );
  const [message, setMessage] = useState<string | null>(null);

  async function simulateWebhook(status: "SUCCEEDED" | "FAILED" | "GATEWAY_DOWN") {
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/payments/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: transaction.idempotencyKey,
          transactionId: transaction.id,
          status,
          externalRef:
            status === "SUCCEEDED"
              ? `${transaction.gateway}-${Date.now().toString().slice(-6)}`
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || "Erreur passerelle.");
        return;
      }

      setOutcome(status);
      if (status === "SUCCEEDED") {
        setMessage("Paiement confirmé ! Reçu PDF et Badge QR générés.");
        router.refresh();
      } else if (status === "FAILED") {
        setMessage(
          "Paiement refusé par la passerelle simulée. Votre inscription reste en attente de paiement (aucun doublon créé)."
        );
      } else {
        setMessage(
          "Passerelle temporairement indisponible. Votre inscription reste en attente ; vous pouvez réessayer à tout moment."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function retryPayment() {
    setLoading(true);
    try {
      const res = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationId: transaction.registration.id,
          gateway: transaction.gateway,
        }),
      });
      const data = await res.json();
      if (data.redirectUrl) {
        router.push(data.redirectUrl);
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
        <div className="bg-gradient-to-r from-[#00843D] to-[#C8252C] text-white px-6 py-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/logo-ubma-wide.png" alt="Logo UBMA" className="h-10 w-auto max-w-[170px] object-contain bg-white rounded-lg p-1 shrink-0" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-white/90">
                Passerelle Simulée • {transaction.gateway}
              </p>
              <h1 className="text-lg font-bold mt-0.5">Terminal de paiement sécurisé</h1>
            </div>
          </div>
          <span className="px-3 py-1 rounded-lg bg-white text-[#00843D] font-mono text-sm font-bold">
            {transaction.amount.toLocaleString("fr-FR")} DZD
          </span>
        </div>

        <div className="p-6 space-y-5">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
            <p>
              <span className="text-slate-500">Manifestation :</span>{" "}
              <strong className="text-slate-900">{transaction.registration.event.title}</strong>
            </p>
            <p>
              <span className="text-slate-500">Participant :</span>{" "}
              <strong className="text-slate-900">
                {transaction.registration.fullName} ({transaction.registration.email})
              </strong>
            </p>
            <p>
              <span className="text-slate-500">Catégorie :</span>{" "}
              <strong className="text-slate-900">{transaction.registration.category}</strong>
            </p>
            <p className="font-mono text-[11px] text-slate-500">
              Clé d&apos;idempotence : {transaction.idempotencyKey}
            </p>
          </div>

          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00843D] shrink-0" />
            <span>
              Mode simulation hackathon : aucune donnée de carte bancaire n&apos;est saisie ou stockée.
            </span>
          </div>

          {message && (
            <div
              role="status"
              className={`p-3.5 rounded-xl border text-xs font-medium ${
                outcome === "SUCCEEDED"
                  ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                  : "bg-amber-50 border-amber-300 text-[#A31B21]"
              }`}
            >
              {message}
            </div>
          )}

          {outcome === "SUCCEEDED" ? (
            <div className="space-y-2.5">
              <Link
                href="/registrations"
                className="w-full py-3 px-4 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Accéder à mon reçu PDF et mon badge QR
              </Link>
              <Link
                href={`/events/${transaction.registration.event.slug}`}
                className="block text-center text-xs font-semibold text-slate-600 hover:underline"
              >
                Retour à la page de la manifestation
              </Link>
            </div>
          ) : outcome === "FAILED" || outcome === "GATEWAY_DOWN" ? (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={retryPayment}
                className="w-full py-3 px-4 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Réessayer le paiement (sans doublon)
              </button>
              <Link
                href="/registrations"
                className="block text-center text-xs font-semibold text-slate-600 hover:underline pt-1"
              >
                Voir mon inscription en attente
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => simulateWebhook("SUCCEEDED")}
                className="w-full py-3 px-4 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Simuler Paiement Réussi
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => simulateWebhook("FAILED")}
                className="w-full py-2.5 px-4 rounded-xl bg-[#C8252C] hover:bg-[#A31B21] text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                Simuler Échec de Paiement
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => simulateWebhook("GATEWAY_DOWN")}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <WifiOff className="w-4 h-4" />
                Simuler Panne Passerelle
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
