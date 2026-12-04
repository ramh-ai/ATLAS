import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { FileDown, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

const TYPE_LABELS: Record<string, string> = {
  RECEIPT: "Reçu de paiement",
  BADGE: "Badge participant QR",
  CERTIFICATE: "Attestation de participation",
  CERT_PARTICIPATION: "Attestation de participation",
  CERT_COMMUNICATION: "Attestation de communication",
  CERT_EVALUATOR: "Attestation d'évaluateur",
  CERT_ORGANIZING: "Attestation comité d'organisation",
  CERT_VOLUNTEER: "Attestation de bénévolat",
  PROGRAMME: "Programme scientifique",
  ABSTRACT_BOOK: "Livre des résumés",
  ATTENDANCE_SHEET: "Feuille d'émargement",
  PARTICIPANTS_LIST: "Liste des participants",
  PROCEEDINGS: "Actes / Proceedings",
  FINAL_REPORT: "Rapport final",
};

export default async function GeneratedDocumentsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const isStaff = ["A2", "A3", "N1", "N2", "N3", "N4"].includes(user.globalRole);

  const documents = await prisma.generatedDocument.findMany({
    where: isStaff
      ? undefined
      : {
          OR: [
            { targetEmail: user.email },
            { registration: { userId: user.id } },
          ],
        },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      event: { select: { title: true, slug: true } },
    },
  });

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
      }}
      title="Documents générés (IN03–IN05)"
      subtitle="Tableau central des reçus, badges QR, attestations de présence et actes"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        {documents.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">
            Aucun document généré pour votre profil actuellement.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Cible</th>
                <th className="py-3 px-4">Manifestation</th>
                <th className="py-3 px-4">Code de vérification</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {TYPE_LABELS[doc.type] || doc.type}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{doc.targetName}</p>
                    {doc.targetEmail && <p className="text-slate-500">{doc.targetEmail}</p>}
                  </td>
                  <td className="py-3 px-4 text-slate-700">{doc.event.title}</td>
                  <td className="py-3 px-4 font-mono font-bold text-[#00662F]">
                    {doc.verificationCode}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-500">
                    {new Date(doc.createdAt).toLocaleString("fr-FR")}
                  </td>
                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                    <a
                      href={`/api/documents/${doc.id}/download`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00843D] text-white font-semibold hover:bg-[#00662F]"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      PDF
                    </a>
                    <Link
                      href={`/verify/${doc.verificationCode}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#00843D]" />
                      Vérifier
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AppShell>
  );
}
