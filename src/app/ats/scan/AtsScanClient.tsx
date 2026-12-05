"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Camera, QrCode, CheckCircle2, XCircle, Award, StopCircle } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { TRANSLATIONS } from "@/lib/i18n";

interface PaidReg {
  id: string;
  fullName: string;
  email: string;
  affiliation: string;
  category: string;
  attendanceMode: "IN_PERSON" | "ONLINE";
  paymentStatus: string;
  transactionRef: string | null;
  checkedInAt: string | null;
  onlineCheckedInAt: string | null;
  event: { title: string; slug: string; endDate: string; status: string };
  documents: Array<{ id: string; type: string; verificationCode: string }>;
}

export function AtsScanClient({ registrations }: { registrations: PaidReg[] }) {
  const router = useRouter();
  const { lang } = useLanguage();
  const t = TRANSLATIONS[lang].scan;
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [scanResult, setScanResult] = useState<{
    valid: boolean;
    message: string;
    detail?: PaidReg;
    certificate?: { verificationCode: string };
  } | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scannerControlsRef = useRef<{ stop: () => void } | null>(null);
  const updatesChannelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    return () => {
      scannerControlsRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    updatesChannelRef.current = new BroadcastChannel("pui-registration-updates");
    return () => {
      updatesChannelRef.current?.close();
      updatesChannelRef.current = null;
    };
  }, []);

  function stopCamera() {
    scannerControlsRef.current?.stop();
    scannerControlsRef.current = null;
    setCameraActive(false);
  }

  async function startCamera() {
    setCameraError(null);
    setCameraStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || !videoRef.current) {
        throw new Error("Camera access is unavailable");
      }

      const { BrowserQRCodeReader } = await import("@zxing/browser");
      const reader = new BrowserQRCodeReader();
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result) => {
          if (!result) return;
          stopCamera();
          void verifyBadge(result.getText());
        }
      );
      scannerControlsRef.current = controls;
      setCameraActive(true);
    } catch {
      stopCamera();
      setCameraError(t.cameraUnavailable);
    } finally {
      setCameraStarting(false);
    }
  }

  async function verifyBadge(inputCode: string) {
    setLoading(true);
    setScanResult(null);
    try {
      const res = await fetch("/api/ats/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: inputCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setScanResult({
          valid: false,
          message: data.error || "Badge invalide.",
        });
      } else {
        setScanResult({
          valid: true,
          message: data.alreadyCheckedIn
            ? `Déjà pointé : ${data.registration.fullName} — ${data.event.title}. Inscription et paiement confirmés (${data.registration.transactionRef}).`
            : `Présence validée pour ${data.registration.fullName} — ${data.event.title} ! Paiement confirmé (${data.registration.transactionRef}).`,
          detail: data.registration,
          certificate: data.certificate
            ? {
                verificationCode: data.certificate.verificationCode,
              }
            : undefined,
        });
        if (data.certificateIssueError) {
          setScanResult((result) =>
            result
              ? { ...result, message: `${result.message} ${data.certificateIssueError}` }
              : result
          );
        }
        updatesChannelRef.current?.postMessage({
          type: "checkin",
          registrationId: data.registration.id,
        });
        setCode("");
        router.refresh();
      }
    } catch {
      setScanResult({ valid: false, message: t.scanFailed });
    } finally {
      setLoading(false);
    }
  }

  async function issueCertificate(registrationId: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/certificates/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId }),
      });
      const data = await res.json();
      if (res.ok) {
        setScanResult({
          valid: true,
          message: `Attestation de présence émise : ${data.document.verificationCode}`,
          certificate: {
            verificationCode: data.document.verificationCode,
          },
        });
        router.refresh();
      } else {
        setScanResult({ valid: false, message: data.error || t.scanFailed });
      }
    } catch {
      setScanResult({ valid: false, message: t.scanFailed });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Scanner Panel */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#00843D]" />
              {t.title}
            </h2>
            {!cameraActive ? (
              <button
                type="button"
                onClick={startCamera}
                disabled={cameraStarting || loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00843D] text-white text-xs font-semibold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                {cameraStarting ? TRANSLATIONS[lang].verifyPage.cameraStarting : t.activateCamera}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C8252C] text-white text-xs font-semibold cursor-pointer"
              >
                <StopCircle className="w-3.5 h-3.5" />
                {t.stopCamera}
              </button>
            )}
          </div>

          {cameraActive && (
            <div className="rounded-xl overflow-hidden bg-black aspect-video">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            </div>
          )}
          {cameraError && <p className="text-xs text-[#C8252C] bg-amber-50 p-2.5 rounded-lg">{cameraError}</p>}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) verifyBadge(code);
            }}
            className="space-y-2.5"
          >
            <label className="block text-xs font-semibold text-slate-700">
              {t.codeLabel}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="BDG-..."
                className="flex-1 px-3 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2.5 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
              >
                {t.validate}
              </button>
            </div>
          </form>

          {scanResult && (
            <div
              role="status"
              className={`p-4 rounded-xl border text-xs space-y-1 ${
                scanResult.valid
                  ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                  : "bg-rose-50 border-rose-300 text-[#A31B21]"
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {scanResult.valid ? (
                  <CheckCircle2 className="w-4 h-4 text-[#00843D] shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#C8252C] shrink-0" />
                )}
                <span>{scanResult.valid ? "Badge valide & Payé" : "Refusé"}</span>
              </div>
              <p>{scanResult.message}</p>
              {scanResult.certificate && (
                <Link
                  href={`/verify/${scanResult.certificate.verificationCode}`}
                  className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                >
                  Vérifier l&apos;attestation QR ({scanResult.certificate.verificationCode})
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Paid Attendees Quick Check-in & Certificate Issuance */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Participants payés ({registrations.length})
          </h2>

          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {registrations.map((reg) => {
              const badge = reg.documents.find((d) => d.type === "BADGE");
              const cert = reg.documents.find(
                (d) => d.type === "CERTIFICATE" || d.type === "CERT_PARTICIPATION"
              );
              const isCheckedIn = Boolean(reg.checkedInAt || reg.onlineCheckedInAt);
              const checkedInOnline = reg.attendanceMode === "ONLINE" && isCheckedIn;
              const eventEnded =
                reg.event.status === "CLOSED" || Date.now() >= new Date(reg.event.endDate).getTime();

              return (
                <div
                  key={reg.id}
                  data-reg-email={reg.email}
                  className="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">{reg.fullName}</p>
                    <p className="text-xs text-slate-600">
                      {reg.email} • {reg.category} • {reg.event.title.slice(0, 35)}…
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Badge : {badge?.verificationCode || "—"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isCheckedIn ? (
                      <span className="px-2.5 py-1 rounded-lg bg-[#EBF7F0] text-[#00662F] text-xs font-semibold">
                        {checkedInOnline ? "Présent (en ligne)" : "Présent"}
                      </span>
                    ) : badge ? (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => verifyBadge(badge.verificationCode)}
                        className="px-3 py-1.5 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
                      >
                        Scanner / Pointer
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold">
                        En attente badge
                      </span>
                    )}

                    {isCheckedIn && !cert &&
                      (eventEnded ? (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => issueCertificate(reg.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                          Délivrer attestation
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold">
                          {t.certificateAfterEvent}
                        </span>
                      ))}

                    {cert && (
                      <Link
                        href={`/verify/${cert.verificationCode}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-300 text-emerald-900 text-xs font-semibold hover:bg-emerald-50"
                      >
                        Vérifier ({cert.verificationCode})
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
