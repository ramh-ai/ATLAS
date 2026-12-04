"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Play } from "lucide-react";

interface OpenApiSpec {
  info: { title: string; version: string; description: string };
  paths: Record<
    string,
    Record<
      string,
      {
        tags?: string[];
        summary?: string;
        description?: string;
        responses?: Record<string, { description: string }>;
      }
    >
  >;
}

export default function SwaggerDocsPage() {
  const [spec, setSpec] = useState<OpenApiSpec | null>(null);
  const [tryOutput, setTryOutput] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/openapi.json")
      .then((r) => r.json())
      .then(setSpec)
      .catch(() => {});
  }, []);

  async function testEndpoint(method: string, path: string) {
    if (method !== "GET" || path.includes("{")) {
      setTryOutput(`Endpoint ${method.toUpperCase()} ${path} prêt — utilisez curl ou l'interface applicative.`);
      return;
    }
    const res = await fetch(path);
    const text = await res.text();
    setTryOutput(`HTTP ${res.status} ${path}\n\n${text.slice(0, 1200)}`);
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-800 hover:underline">
            <ArrowLeft className="w-4 h-4" />
            Retour au tableau de bord
          </Link>
          <a
            href="/api/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-mono font-semibold"
          >
            Télécharger /api/openapi.json
          </a>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <BookOpen className="w-6 h-6 text-blue-800" />
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                {spec?.info.title || "OpenAPI / Swagger — PUI R6"}
              </h1>
              <p className="text-sm text-slate-600 mt-1">{spec?.info.description}</p>
            </div>
          </div>
        </div>

        {tryOutput && (
          <pre className="p-4 rounded-xl bg-slate-900 text-emerald-300 text-xs overflow-x-auto font-mono">
            {tryOutput}
          </pre>
        )}

        {spec && (
          <div className="space-y-3">
            {Object.entries(spec.paths).map(([path, methods]) =>
              Object.entries(methods).map(([method, op]) => (
                <div
                  key={`${method}-${path}`}
                  className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-mono font-bold uppercase ${
                          method === "get"
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-blue-100 text-blue-900"
                        }`}
                      >
                        {method}
                      </span>
                      <code className="text-sm font-mono font-bold text-slate-900">{path}</code>
                      {op.tags?.[0] && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {op.tags[0]}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-800 font-medium">{op.summary}</p>
                    {op.description && <p className="text-xs text-slate-600">{op.description}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => testEndpoint(method.toUpperCase(), path)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    Tester
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
