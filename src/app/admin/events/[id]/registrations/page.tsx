import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { canReadRegistrations, canViewEventPayments } from "@/lib/rbac";
import { Download, QrCode } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminEventRegistrationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canReadRegistrations(user.globalRole) || user.globalRole === "A1") {
    redirect("/dashboard");
  }

  const { id } = await params;
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      organizingCommittee: { select: { userId: true, role: true } },
      registrations: {
        orderBy: { createdAt: "desc" },
        include: { documents: true },
      },
    },
  });

  if (!event) notFound();

  const canSeePayments = canViewEventPayments(user, event, event.organizingCommittee);
  const paidCount = event.registrations.filter((r) => r.paymentStatus === "PAID").length;
  const checkedInCount = event.registrations.filter((r) => r.checkedInAt !== null).length;
  const totalRevenue = event.registrations
    .filter((r) => r.paymentStatus === "PAID")
    .reduce((acc, r) => acc + r.feeAmount, 0);

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
      }}
      title={`Inscriptions — ${event.title}`}
      subtitle="Liste des inscrits, suivi des paiements et statistiques de présence (IN06)"
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500 uppercase">Total inscrits</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{event.registrations.length}</p>
          </div>
          {canSeePayments && (
            <>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <p className="text-xs font-semibold text-slate-500 uppercase">Paiements validés</p>
                <p className="text-2xl font-extrabold text-[#00843D] mt-1">{paidCount}</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <p className="text-xs font-semibold text-slate-500 uppercase">Recettes encaissées</p>
                <p className="text-2xl font-extrabold text-slate-900 mt-1">
                  {totalRevenue.toLocaleString("fr-FR")} DZD
                </p>
              </div>
            </>
          )}
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500 uppercase">Présents (scan ATS)</p>
            <p className="text-2xl font-extrabold text-[#00843D] mt-1">{checkedInCount}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/admin/events/${event.id}`}
            className="text-xs font-semibold text-[#00843D] hover:underline"
          >
            ← Retour à la fiche manifestation
          </Link>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/events/${event.id}/registrations-csv`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </a>
            <a
              href={`/api/events/${event.id}/editions?type=participants_pdf`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Liste Participants PDF
            </a>
            <a
              href={`/api/events/${event.id}/editions?type=attendance_sheet`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Feuille d&apos;émargement PDF
            </a>
            {["A3", "A2", "N4"].includes(user.globalRole) && (
              <Link
                href="/ats/scan"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold hover:bg-[#00662F]"
              >
                <QrCode className="w-3.5 h-3.5" />
                Ouvrir le scanner ATS
              </Link>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                <th className="py-3 px-4">Participant</th>
                <th className="py-3 px-4">Affiliation</th>
                <th className="py-3 px-4">Catégorie</th>
                {canSeePayments && <th className="py-3 px-4">Montant</th>}
                {canSeePayments && <th className="py-3 px-4">Paiement</th>}
                <th className="py-3 px-4">Présence</th>
                <th className="py-3 px-4">Code Badge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {event.registrations.map((reg) => {
                const badge = reg.documents.find((d) => d.type === "BADGE");
                return (
                  <tr key={reg.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{reg.fullName}</p>
                      <p className="text-slate-500 font-mono">{reg.email}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{reg.affiliation}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={reg.category} />
                    </td>
                    {canSeePayments && <td className="py-3 px-4 font-semibold">{reg.feeAmount} DZD</td>}
                    {canSeePayments && (
                      <td className="py-3 px-4">
                        <StatusBadge status={reg.paymentStatus} />
                      </td>
                    )}
                    <td className="py-3 px-4">
                      {reg.checkedInAt ? (
                        <span className="text-[#00843D] font-semibold">
                          Présent ({new Date(reg.checkedInAt).toLocaleTimeString("fr-FR")})
                        </span>
                      ) : (
                        <span className="text-slate-400">Non pointé</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      {badge?.verificationCode || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
