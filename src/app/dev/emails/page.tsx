import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Mail, ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DevEmailsPage() {
  const emails = await prisma.devEmail.findMany({
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#00843D] hover:underline mb-2">
              <ArrowLeft className="w-4 h-4" />
              Retour au tableau de bord
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Mail className="w-6 h-6 text-[#00843D]" />
              Boîte e-mails sortants (MailHog / Dev)
            </h1>
            <p className="text-sm text-slate-600">
              Tous les e-mails générés par la plateforme (invitations comité externe, validations, notifications de décision, reçus).
            </p>
          </div>
        </div>

        {emails.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-600">
            Aucun e-mail envoyé pour le moment.
          </div>
        ) : (
          <div className="space-y-4">
            {emails.map((em) => (
              <div key={em.id} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{em.subject}</span>
                    <span className="ml-3 text-slate-600">À : {em.to}</span>
                  </div>
                  <span className="text-slate-500">
                    {new Date(em.createdAt).toLocaleString("fr-FR")}
                  </span>
                </div>
                <div className="p-5 text-sm text-slate-800 whitespace-pre-wrap">{em.text}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
