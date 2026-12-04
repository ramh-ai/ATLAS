import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { CheckCircle2, XCircle, ArrowLeft, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

const DOC_LABELS: Record<string, string> = {
  RECEIPT: "Reçu officiel de paiement",
  BADGE: "Badge nominatif de participant",
  CERTIFICATE: "Attestation officielle de participation",
  PROCEEDINGS: "Actes scientifiques (Proceedings)",
  FINAL_REPORT: "Rapport final de manifestation",
};

export default async function VerifyCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const decoded = decodeURIComponent(code).trim();

  const doc = await prisma.generatedDocument.findUnique({
    where: { verificationCode: decoded },
    include: {
      event: { select: { title: true, slug: true, startDate: true, endDate: true, venue: true } },
      registration: { select: { category: true, paymentStatus: true, checkedInAt: true } },
    },
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800 hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" />
            Accueil PUI – R6
          </Link>
          <Link href="/verify" className="text-xs font-semibold text-slate-600 hover:underline">
            Autre vérification
          </Link>
        </div>

        {!doc ? (
          <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-center space-y-2">
            <XCircle className="w-12 h-12 text-rose-700 mx-auto" />
            <h1 className="text-xl font-bold text-rose-950">Document non reconnu</h1>
            <p className="text-sm text-rose-800">
              Aucun document authentique ne correspond au code{" "}
              <code className="font-mono font-bold">{decoded}</code>.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center gap-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-700 shrink-0" />
              <div>
                <p className="text-xs font-bold uppercase text-emerald-800 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Authenticité confirmée
                </p>
                <h1 className="text-lg font-extrabold text-emerald-950">
                  {DOC_LABELS[doc.type] || doc.type}
                </h1>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Bénéficiaire</dt>
                <dd className="font-bold text-slate-900 text-right">{doc.targetName}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Manifestation</dt>
                <dd className="font-semibold text-slate-900 text-right">{doc.event.title}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Dates &amp; Lieu</dt>
                <dd className="text-slate-800 text-right">
                  {new Date(doc.event.startDate).toLocaleDateString("fr-FR")} –{" "}
                  {new Date(doc.event.endDate).toLocaleDateString("fr-FR")} • {doc.event.venue}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Code de vérification</dt>
                <dd className="font-mono font-bold text-blue-900">{doc.verificationCode}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-slate-500">Date d&apos;émission</dt>
                <dd className="font-mono text-slate-700">
                  {new Date(doc.createdAt).toLocaleString("fr-FR")}
                </dd>
              </div>
              {doc.registration && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500">Présence pointée</dt>
                  <dd className="font-semibold text-emerald-800">
                    {doc.registration.checkedInAt
                      ? `Confirmée (${new Date(doc.registration.checkedInAt).toLocaleString("fr-FR")})`
                      : "Non pointée"}
                  </dd>
                </div>
              )}
            </dl>

            <div className="pt-2">
              <Link
                href={`/events/${doc.event.slug}`}
                className="block w-full py-2.5 px-4 rounded-xl bg-slate-900 text-white text-center text-xs font-semibold hover:bg-slate-800"
              >
                Voir la page publique de la manifestation
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
