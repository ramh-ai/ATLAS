"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { WorkflowTimeline, type TimelineStep } from "@/components/WorkflowTimeline";
import { CreditCard, FileText, QrCode, Award, ShieldCheck } from "lucide-react";

interface RegItem {
  id: string;
  fullName: string;
  email: string;
  category: string;
  attendanceMode?: string;
  onlineCheckinToken?: string | null;
  feeAmount: number;
  paymentStatus: string;
  transactionRef: string | null;
  paidAt: string | null;
  checkedInAt: string | null;
  createdAt: string;
  event: { id: string; slug: string; title: string; startDate: string; venue: string };
  documents: Array<{
    id: string;
    type: "RECEIPT" | "BADGE" | "CERTIFICATE" | "CERT_PARTICIPATION";
    verificationCode: string;
    createdAt: string;
  }>;
  transactions: Array<{ id: string; gateway: string; status: string; createdAt: string }>;
}

export function RegistrationsClient({ registrations }: { registrations: RegItem[] }) {
  const router = useRouter();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [gatewayMap, setGatewayMap] = useState<Record<string, "SATIM" | "CIB" | "DAHABIA">>({});
  const hasPendingCheckin = registrations.some(
    (registration) =>
      registration.paymentStatus === "PAID" && !registration.checkedInAt
  );

  useEffect(() => {
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("pui-registration-updates");
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };

    if (channel) {
      channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type === "checkin") router.refresh();
      };
    }
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      channel?.close();
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [router]);

  useEffect(() => {
    if (!hasPendingCheckin) return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [router, hasPendingCheckin]);

  async function retryPay(regId: string) {
    setLoadingId(regId);
    try {
      const gateway = gatewayMap[regId] || "SATIM";
      const res = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: regId, gateway }),
      });
      const data = await res.json();
      if (data.redirectUrl) {
        router.push(data.redirectUrl);
      }
    } finally {
      setLoadingId(null);
    }
  }

  if (registrations.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-600">
        Vous n&apos;avez pas encore d&apos;inscription enregistrée.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {registrations.map((reg) => {
        const receipt = reg.documents.find((d) => d.type === "RECEIPT");
        const badge = reg.documents.find((d) => d.type === "BADGE");
        const certificate = reg.documents.find(
          (d) => d.type === "CERTIFICATE" || d.type === "CERT_PARTICIPATION"
        );

        const w3Steps: TimelineStep[] = [
          {
            label: "Choix catégorie",
            description: `${reg.category} — ${reg.feeAmount.toLocaleString("fr-FR")} DZD`,
            state: "done",
            timestamp: reg.createdAt,
          },
          {
            label: "Paiement & Reçu",
            description: reg.transactionRef ? `Réf. ${reg.transactionRef}` : "En attente de règlement",
            state: reg.paymentStatus === "PAID" ? "done" : "current",
            timestamp: reg.paidAt,
          },
          {
            label: "Badge & Scan Jour J",
            description: reg.checkedInAt ? "Présence confirmée par ATS" : "À scanner à l'accueil",
            state: reg.checkedInAt ? "done" : reg.paymentStatus === "PAID" ? "current" : "upcoming",
            timestamp: reg.checkedInAt,
          },
          {
            label: "Attestation QR",
            description: certificate ? `Code ${certificate.verificationCode}` : "Délivrée après présence",
            state: certificate ? "done" : reg.checkedInAt ? "current" : "upcoming",
            timestamp: certificate?.createdAt,
          },
        ];

        return (
          <div key={reg.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={reg.paymentStatus} />
                  <StatusBadge status={reg.category} />
                  {reg.checkedInAt && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EBF7F0] text-[#00662F] border border-emerald-300">
                      Présent(e) vérifié(e)
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-1.5">{reg.event.title}</h2>
                <p className="text-xs text-slate-600">
                  {reg.fullName} ({reg.email}) • Montant :{" "}
                  <strong>{reg.feeAmount.toLocaleString("fr-FR")} DZD</strong>
                  {reg.transactionRef && ` • Transaction : ${reg.transactionRef}`}
                </p>
              </div>

              {reg.paymentStatus !== "PAID" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={gatewayMap[reg.id] || "SATIM"}
                    onChange={(e) =>
                      setGatewayMap((prev) => ({
                        ...prev,
                        [reg.id]: e.target.value as "SATIM" | "CIB" | "DAHABIA",
                      }))
                    }
                    className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white font-semibold"
                  >
                    <option value="SATIM">SATIM</option>
                    <option value="CIB">CIB</option>
                    <option value="DAHABIA">Dahabia</option>
                  </select>
                  <button
                    type="button"
                    disabled={loadingId === reg.id}
                    onClick={() => retryPay(reg.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    {loadingId === reg.id ? "Ouverture..." : "Payer / Réessayer"}
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {receipt && (
                    <a
                      href={`/api/documents/${receipt.id}/download`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#00843D]" />
                      Reçu PDF
                    </a>
                  )}
                  {badge && (
                    <a
                      href={`/api/documents/${badge.id}/download`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Badge QR ({badge.verificationCode})
                    </a>
                  )}
                  {reg.attendanceMode === "ONLINE" && reg.onlineCheckinToken && (
                    <Link
                      href={`/checkin/${reg.onlineCheckinToken}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00662F] text-white text-xs font-semibold hover:bg-[#005025]"
                    >
                      Lien connexion / pointage en ligne
                    </Link>
                  )}
                  {certificate && (
                    <>
                      <a
                        href={`/api/documents/${certificate.id}/download`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
                      >
                        <Award className="w-3.5 h-3.5" />
                        Attestation PDF
                      </a>
                      <Link
                        href={`/verify/${certificate.verificationCode}`}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-emerald-300 text-emerald-900 text-xs font-semibold hover:bg-emerald-50"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Vérifier QR
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>

            <WorkflowTimeline title="Workflow W3 — Parcours d'inscription" steps={w3Steps} />
          </div>
        );
      })}
    </div>
  );
}
