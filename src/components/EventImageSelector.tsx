"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { EVENT_IMAGE_LIBRARY } from "@/lib/event-image-library";

export type EventImageSelection =
  | { kind: "library"; path: (typeof EVENT_IMAGE_LIBRARY)[number]["path"] }
  | { kind: "upload"; file: File }
  | { kind: "remove" }
  | null;

export function EventImageSelector({
  initialImageSrc,
  selection,
  onChange,
}: {
  initialImageSrc: string | null;
  selection: EventImageSelection;
  onChange: (selection: EventImageSelection) => void;
}) {
  const [filePreview, setFilePreview] = useState<string | null>(null);

  useEffect(() => {
    if (filePreview) return () => URL.revokeObjectURL(filePreview);
  }, [filePreview]);

  function chooseSelection(next: EventImageSelection) {
    setFilePreview(next?.kind === "upload" ? URL.createObjectURL(next.file) : null);
    onChange(next);
  }

  const previewSrc =
    selection?.kind === "library"
      ? selection.path
      : selection?.kind === "upload"
        ? filePreview
        : selection?.kind === "remove"
          ? null
          : initialImageSrc;

  return (
    <div className="space-y-3">
      <div className="relative h-40 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        {previewSrc ? (
          <Image
            src={previewSrc}
            alt="Aperçu de l'image de la manifestation"
            fill
            unoptimized
            sizes="(max-width: 768px) 100vw, 700px"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Aucune image sélectionnée
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {EVENT_IMAGE_LIBRARY.map((image) => {
          const selected = selection?.kind === "library" && selection.path === image.path;
          return (
            <button
              key={image.path}
              type="button"
              aria-pressed={selected}
              onClick={() => chooseSelection({ kind: "library", path: image.path })}
              className={`overflow-hidden rounded-lg border text-left text-xs font-semibold ${
                selected ? "border-[#00843D] ring-2 ring-[#00843D]/30" : "border-slate-200"
              }`}
            >
              <span className="relative block h-16 bg-slate-100">
                <Image src={image.path} alt="" fill unoptimized sizes="220px" className="object-cover" />
              </span>
              <span className="block p-2">{image.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">
          Choisir une image depuis l&apos;appareil
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) chooseSelection({ kind: "upload", file });
              event.currentTarget.value = "";
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => chooseSelection({ kind: "remove" })}
          disabled={!previewSrc}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Retirer l&apos;image
        </button>
      </div>
      <p className="text-xs text-slate-500">JPEG, PNG ou WebP, 5 Mo maximum.</p>
    </div>
  );
}
