"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Camera, Search, ShieldCheck, StopCircle } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { TRANSLATIONS } from "@/lib/i18n";
import { extractQrCode } from "@/lib/qr-code";

export default function VerifyLookupPage() {
  const router = useRouter();
  const { lang } = useLanguage();
  const v = TRANSLATIONS[lang].verifyPage;
  const scan = TRANSLATIONS[lang].scan;
  const [code, setCode] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scannerControlsRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    return () => scannerControlsRef.current?.stop();
  }, []);

  function stopCamera() {
    scannerControlsRef.current?.stop();
    scannerControlsRef.current = null;
    setCameraActive(false);
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    router.push(`/verify/${encodeURIComponent(extractQrCode(code))}`);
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

          const scannedCode = extractQrCode(result.getText());
          stopCamera();
          setCode(scannedCode);
          router.push(`/verify/${encodeURIComponent(scannedCode)}`);
        }
      );

      scannerControlsRef.current = controls;
      setCameraActive(true);
    } catch {
      stopCamera();
      setCameraError(scan.cameraUnavailable);
    } finally {
      setCameraStarting(false);
    }
  }

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <div className="h-1.5 w-full flex">
        <div className="flex-1 bg-[#00843D]" />
        <div className="flex-1 bg-white" />
        <div className="flex-1 bg-[#C8252C]" />
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#00843D] shadow-sm p-8 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00843D] hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              {v.backHome}
            </Link>
            <LanguageSwitcher />
          </div>

          <div className="flex items-center gap-3">
            <img src="/logo-ubma-wide.png" alt="Logo UBMA" className="h-12 w-auto max-w-[210px] object-contain shrink-0" />
            <div>
              <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#00843D]" />
                {v.title}
              </h1>
              <p className="text-xs text-slate-600">{v.subtitle}</p>
            </div>
          </div>

          <div className="space-y-3">
            {!cameraActive ? (
              <button
                type="button"
                onClick={startCamera}
                disabled={cameraStarting}
                className="w-full py-2.5 px-4 rounded-xl border border-[#00843D] text-[#00662F] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#EBF7F0] disabled:opacity-60 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                {cameraStarting ? v.cameraStarting : v.scanQrBtn}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="w-full py-2.5 px-4 rounded-xl bg-[#C8252C] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <StopCircle className="w-4 h-4" />
                {scan.stopCamera}
              </button>
            )}

            <div
              className={
                cameraActive
                  ? "aspect-video overflow-hidden rounded-xl bg-black"
                  : "hidden"
              }
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />
            </div>
            {cameraError && (
              <p role="alert" className="rounded-lg bg-amber-50 p-2.5 text-xs text-[#C8252C]">
                {cameraError}
              </p>
            )}
          </div>

          <form onSubmit={handleSearch} className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700">{v.codeLabel}</label>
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
              {v.searchBtn}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
