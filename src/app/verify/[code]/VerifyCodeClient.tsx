"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, ArrowLeft, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { TRANSLATIONS } from "@/lib/i18n";

const DOC_LABELS: Record<string, Record<string, string>> = {
  fr: {
    RECEIPT: "Reçu officiel de paiement",
    BADGE: "Badge nominatif de participant",
    CERTIFICATE: "Attestation de participation",
    CERT_PARTICIPATION: "Attestation de participation",
    CERT_COMMUNICATION: "Attestation de communication",
    CERT_EVALUATOR: "Attestation d'évaluateur scientifique",
    CERT_ORGANIZING: "Attestation de membre du comité d'organisation",
    CERT_VOLUNTEER: "Attestation de bénévolat",
    PROGRAMME: "Programme scientifique",
    ABSTRACT_BOOK: "Livre des résumés",
    PROCEEDINGS: "Actes scientifiques (Proceedings)",
    FINAL_REPORT: "Rapport final de manifestation",
  },
  en: {
    RECEIPT: "Official Payment Receipt",
    BADGE: "Participant Named Badge",
    CERTIFICATE: "Participation Certificate",
    CERT_PARTICIPATION: "Participation Certificate",
    CERT_COMMUNICATION: "Communication Presentation Certificate",
    CERT_EVALUATOR: "Scientific Reviewer Certificate",
    CERT_ORGANIZING: "Organizing Committee Certificate",
    CERT_VOLUNTEER: "Volunteer Certificate",
    PROGRAMME: "Scientific Programme",
    ABSTRACT_BOOK: "Abstract Book",
    PROCEEDINGS: "Scientific Proceedings",
    FINAL_REPORT: "Final Event Report",
  },
  ar: {
    RECEIPT: "وصل دفع رسمي",
    BADGE: "شارة مشارك اسمية",
    CERTIFICATE: "شهادة مشاركة",
    CERT_PARTICIPATION: "شهادة مشاركة",
    CERT_COMMUNICATION: "شهادة مداخلة علمية",
    CERT_EVALUATOR: "شهادة تحكيم علمي",
    CERT_ORGANIZING: "شهادة عضو اللجنة التنظيمية",
    CERT_VOLUNTEER: "شهادة تطوع",
    PROGRAMME: "البرنامج العلمي",
    ABSTRACT_BOOK: "كتاب الملخصات",
    PROCEEDINGS: "وقائع الملتقى العلمي",
    FINAL_REPORT: "التقرير الختامي للتظاهرة",
  },
};

export function VerifyCodeClient({
  decoded,
  doc,
  canCheckIn,
  eventEnded,
}: {
  decoded: string;
  canCheckIn: boolean;
  eventEnded: boolean;
  doc: {
    type: string;
    targetName: string;
    verificationCode: string;
    createdAt: string;
    status: "VALID" | "REVOKED";
    holderRole: string | null;
    event: { title: string };
  } | null;
}) {
  const { lang } = useLanguage();
  const v = TRANSLATIONS[lang].verifyPage;
  const checkinRequestRef = useRef<{
    code: string;
    request: Promise<{
      ok: boolean;
      result: {
        alreadyCheckedIn?: boolean;
        event?: { title: string };
        registration?: { id: string; fullName: string };
        error?: string;
      };
    }>;
  } | null>(null);
  const [attendanceResult, setAttendanceResult] = useState<{
    state: "confirmed" | "already" | "error";
    registrationName?: string;
    eventTitle?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!canCheckIn) return;

    let active = true;

    async function recordAttendance() {
      try {
        let request = checkinRequestRef.current;
        if (!request || request.code !== decoded) {
          const promise = fetch("/api/ats/scan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: decoded }),
          }).then(async (response) => ({
            ok: response.ok,
            result: (await response.json()) as {
              alreadyCheckedIn?: boolean;
              event?: { title: string };
              registration?: { id: string; fullName: string };
              error?: string;
            },
          }));
          request = { code: decoded, request: promise };
          checkinRequestRef.current = request;
        }
        const { ok, result } = await request.request;

        if (!ok) {
          throw new Error(result.error || "");
        }
        if (!result.event || !result.registration) {
          throw new Error("");
        }
        if (!active) return;

        const alreadyCheckedIn = result.alreadyCheckedIn === true;
        setAttendanceResult({
          state: alreadyCheckedIn ? "already" : "confirmed",
          registrationName: result.registration.fullName,
          eventTitle: result.event.title,
        });
        if (typeof BroadcastChannel !== "undefined") {
          const channel = new BroadcastChannel("pui-registration-updates");
          channel.postMessage({
            type: "checkin",
            registrationId: result.registration.id,
          });
          channel.close();
        }
      } catch (error) {
        if (!active) return;
        setAttendanceResult({
          state: "error",
          error: error instanceof Error ? error.message : undefined,
        });
      }
    }

    void recordAttendance();
    return () => {
      active = false;
    };
  }, [canCheckIn, decoded]);

  const roleLabels: Record<string, string> = {
    PARTICIPANT: TRANSLATIONS[lang].role.participant,
    AUTHOR: TRANSLATIONS[lang].role.author,
    SPEAKER: TRANSLATIONS[lang].role.speaker,
    REVIEWER: TRANSLATIONS[lang].role.reviewer,
    SCIENTIFIC_COMMITTEE: TRANSLATIONS[lang].role.scientificCommittee,
    ORGANIZING_COMMITTEE: TRANSLATIONS[lang].role.organizingCommittee,
    VOLUNTEER: TRANSLATIONS[lang].role.volunteer,
    ATS: TRANSLATIONS[lang].role.ats,
  };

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
            <img src="/logo-ubma-wide.png" alt="Logo UBMA" className="h-11 w-auto max-w-[190px] object-contain" />
            <p className="text-xs font-bold uppercase text-[#C8252C]">
              {TRANSLATIONS[lang].brandSub}
            </p>
          </div>

          {!doc || doc.status === "REVOKED" ? (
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

              {canCheckIn && !attendanceResult && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-[#00662F]"
                >
                  <p className="font-semibold">{v.checkinPending}</p>
                </div>
              )}
              {attendanceResult && (
                <div
                  role={attendanceResult.state === "error" ? "alert" : "status"}
                  className={`rounded-xl border p-4 text-sm ${
                    attendanceResult.state === "error"
                      ? "border-rose-300 bg-rose-50 text-[#A31B21]"
                      : "border-emerald-300 bg-emerald-50 text-[#00662F]"
                  }`}
                >
                  <p className="font-semibold">
                    {attendanceResult.state === "error"
                      ? attendanceResult.error || v.checkinFailed
                      : `${attendanceResult.state === "already" ? v.checkinAlready : v.checkinConfirmed} ${attendanceResult.registrationName} — ${attendanceResult.eventTitle}`}
                  </p>
                  {attendanceResult.state === "confirmed" ||
                  attendanceResult.state === "already" ? (
                    <>
                      <p className="mt-1 text-xs">
                        {eventEnded ? v.certificateReady : v.checkinNextStep}
                      </p>
                      <Link
                        href="/ats/scan"
                        className="mt-2 inline-flex rounded-lg bg-[#00843D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#00662F]"
                      >
                        {v.openAts}
                      </Link>
                    </>
                  ) : null}
                </div>
              )}

              <dl className="divide-y divide-slate-100 text-sm">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">{v.beneficiary}</dt>
                  <dd className="font-bold text-slate-900 text-end">{doc.targetName}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">{v.event}</dt>
                  <dd className="font-semibold text-slate-900 text-end">{doc.event.title}</dd>
                </div>
                {doc.holderRole && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">{lang === "ar" ? "الدور" : lang === "en" ? "Role" : "Rôle"}</dt>
                    <dd className="font-semibold text-slate-900 text-end">
                      {roleLabels[doc.holderRole] || doc.holderRole}
                    </dd>
                  </div>
                )}
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">{v.issuedAt}</dt>
                  <dd className="font-mono text-slate-700">
                    {new Date(doc.createdAt).toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR")}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">{v.code}</dt>
                  <dd className="font-mono font-bold text-[#00662F]">{doc.verificationCode}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
