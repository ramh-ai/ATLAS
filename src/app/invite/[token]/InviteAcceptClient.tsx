"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ArrowRight } from "lucide-react";

export function InviteAcceptClient(props: {
  token: string;
  memberName: string;
  memberEmail: string;
  memberAffiliation: string;
  role: string;
  eventTitle: string;
  venue: string;
  dates: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function acceptInvite() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/invite/${props.token}/accept`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'acceptation.");
        return;
      }
      router.push(data.redirectTo || "/reviews");
      router.refresh();
    } catch {
      setError("Erreur réseau.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 text-[#00843D] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-[#00843D]">Comité Scientifique • EV03</p>
            <h1 className="text-xl font-bold text-slate-900">Invitation membre externe</h1>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-sm">
          <p className="font-bold text-slate-900">{props.eventTitle}</p>
          <p className="text-slate-600">
            {props.dates} • {props.venue}
          </p>
          <p className="text-slate-700 pt-1">
            Invité(e) : <strong>{props.memberName}</strong> ({props.memberAffiliation})
          </p>
          <p className="text-xs font-semibold text-[#00843D]">
            Rôle assigné : {props.role === "PRESIDENT" ? "Président(e) du comité" : "Évaluateur(rice)"}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#C8252C]/40 text-sm text-[#C8252C]">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={acceptInvite}
          className="w-full py-3 px-4 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? "Activation de l'accès..." : "Accepter et accéder à mon espace évaluateur"}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
