"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, ArrowLeft, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { TRANSLATIONS } from "@/lib/i18n";

const DOC_LABELS: Record<string, Record<string, string>> = {
  fr: {
    RECEIPT: "Reçu officiel de paiement",
    BADGE: "Badge nominatif de participant",
    CERTIFICATE: "Attestation officielle de participation",
    PROCEEDINGS: "Actes scientifiques (Proceedings)",
    FINAL_REPORT: "Rapport final de manifestation",
  },
  en: {
    RECEIPT: "Official Payment Receipt",
    BADGE: "Participant Named Badge",
    CERTIFICATE: "Official Attendance Certificate",
    PROCEEDINGS: "Scientific Proceedings",
    FINAL_REPORT: "Final Event Report",
  },
  ar: {
    RECEIPT: "وصل دفع رسمي",
    BADGE: "شارة مشارك اسمية",
    CERTIFICATE: "شهادة مشاركة وحضور رسمية",
    PROCEEDINGS: "وقائع الملتقى العلمي",
    FINAL_REPORT: "التقرير الختامي للتظاهرة",
  },
};

export function VerifyCodeClient({
  decoded,
  doc,
}: {
  decoded: string;
  doc: {
    type: string;
    targetName: string;
    verificationCode: string;
    createdAt: string;
    event: { title: string; slug: string; startDate: string; endDate: string; venue: string };
    registration: { checkedInAt: string | null } | null;
  } | null;
}) {
  const { lang } = useLanguage();
  const v = TRANSLATIONS[lang].verifyPage;

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <div className="h-1.5 w-full flex">
        <div className="flex-1 bg-[#00843D]" />
        <div className="flex-1 bg-white" />
        <div className="flex-1 bg-[#C8252C]" />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00843D] hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              {v.backHome}
            </Link>
            <LanguageSwitcher />
          </div>

          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <img src="/logo-ubma.png" alt="Logo UBMA" className="w-11 h-11 object-contain" />
            <p className="text-xs font-bold uppercase text-[#C8252C]">
              {TRANSLATIONS[lang].brandSub}
            </p>
          </div>

          {!doc ? (
            <div className="p-6 rounded-xl bg-[#FDF2F2] border border-[#C8252C]/40 text-center space-y-2">
              <XCircle className="w-12 h-12 text-[#C8252C] mx-auto" />
              <h1 className="text-xl font-bold text-[#A31B21]">{v.invalid}</h1>
              <p className="text-sm text-[#C8252C]">
                <code className="font-mono font-bold">{decoded}</code>
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="p-5 rounded-xl bg-[#EBF7F0] border border-[#00843D]/40 flex items-center gap-3">
                <CheckCircle2 className="w-10 h-10 text-[#00843D] shrink-0" />
                <div>
                  <p className="text-xs font-bold uppercase text-[#00662F] flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {v.authentic}
                  </p>
                  <h1 className="text-lg font-extrabold text-[#00662F]">
                    {DOC_LABELS[lang]?.[doc.type] || doc.type}
                  </h1>
                </div>
              </div>

              <dl className="divide-y divide-slate-100 text-sm">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">{v.beneficiary}</dt>
                  <dd className="font-bold text-slate-900 text-end">{doc.targetName}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">{v.event}</dt>
                  <dd className="font-semibold text-slate-900 text-end">{doc.event.title}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">{v.datesVenue}</dt>
                  <dd className="text-slate-800 text-end">
                    {new Date(doc.event.startDate).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR")} –{" "}
                    {new Date(doc.event.endDate).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR")} •{" "}
                    {doc.event.venue}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">{v.code}</dt>
                  <dd className="font-mono font-bold text-[#00662F]">{doc.verificationCode}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">{v.issuedAt}</dt>
                  <dd className="font-mono text-slate-700">
                    {new Date(doc.createdAt).toLocaleString(lang === "en" ? "en-GB" : "fr-FR")}
                  </dd>
                </div>
                {doc.registration && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">{v.checkedIn}</dt>
                    <dd className="font-semibold text-[#00662F]">
                      {doc.registration.checkedInAt
                        ? `${v.confirmed} (${new Date(doc.registration.checkedInAt).toLocaleString(
                            lang === "en" ? "en-GB" : "fr-FR"
                          )})`
                        : v.notCheckedIn}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="pt-2">
                <Link
                  href={`/events/${doc.event.slug}`}
                  className="block w-full py-2.5 px-4 rounded-xl bg-[#00843D] text-white text-center text-xs font-semibold hover:bg-[#00662F]"
                >
                  {v.viewPublic}
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
