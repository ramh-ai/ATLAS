import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { issueParticipationCertificate } from "@/lib/participation-certificate";
import { CheckCircle2, Video, AlertTriangle } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function OnlineCheckinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const reg = await prisma.registration.findUnique({
    where: { onlineCheckinToken: token },
    include: {
      event: {
        include: {
          sessions: {
            where: { publishedAt: { not: null }, visioUrl: { not: null } },
            orderBy: { startTime: "asc" },
          },
        },
      },
    },
  });

  if (!reg) notFound();

  const isPaid = reg.paymentStatus === "PAID";
  let checkedInAt = reg.checkedInAt;
  let certificate: { verificationCode: string } | undefined;
  let certificateIssueError: string | undefined;

  if (isPaid && !reg.checkedInAt) {
    const now = new Date();
    await prisma.registration.update({
      where: { id: reg.id },
      data: {
        onlineCheckedInAt: now,
        checkedInAt: now,
      },
    });
    checkedInAt = now;
    await recordAudit({
      actorId: reg.userId,
      action: "ONLINE_LINK_CHECKIN",
      entityType: "Registration",
      entityId: reg.id,
      metadata: { eventId: reg.eventId, email: reg.email },
    });
  }

  if (isPaid) {
    try {
      const result = await issueParticipationCertificate(reg.id, reg.userId);
      if (result.status === "issued") {
        certificate = { verificationCode: result.document.verificationCode };
      }
    } catch (error) {
      console.error(
        `[checkin] Failed to issue participation certificate for registration ${reg.id}:`,
        error
      );
      certificateIssueError = "Le pointage est confirmé, mais l'attestation n'a pas pu être générée.";
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
        {isPaid ? (
          <>
            <div className="flex items-center gap-3 text-[#00843D]">
              <CheckCircle2 className="w-8 h-8 shrink-0" />
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Pointage en ligne confirmé
                </h1>
                <p className="text-xs text-slate-600">{reg.event.title}</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#EBF7F0] border border-[#00843D]/30 text-sm text-[#00662F] space-y-1">
              <p>
                Participant(e) : <strong>{reg.fullName}</strong> ({reg.category})
              </p>
              <p>
                Présence enregistrée le :{" "}
                <strong>{checkedInAt ? new Date(checkedInAt).toLocaleString("fr-FR") : "Maintenant"}</strong>
              </p>
            </div>

            {certificate && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-950 space-y-2">
                <p className="font-semibold">
                  Votre attestation QR est disponible ({certificate.verificationCode}).
                </p>
                <div className="flex flex-wrap gap-4 text-xs font-semibold">
                  <Link href={`/verify/${certificate.verificationCode}`} className="underline">
                    Vérifier l&apos;attestation
                  </Link>
                  <Link href="/documents" className="underline">
                    Mes documents
                  </Link>
                </div>
              </div>
            )}
            {certificateIssueError && (
              <p className="text-sm text-amber-800">{certificateIssueError}</p>
            )}

            {reg.event.sessions.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-[#00843D]" />
                  Liens visioconférence des sessions
                </h2>
                <ul className="space-y-2 text-xs">
                  {reg.event.sessions.map((s) => (
                    <li
                      key={s.id}
                      className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{s.title}</p>
                        <p className="text-slate-500">
                          {new Date(s.startTime).toLocaleString("fr-FR")}
                        </p>
                      </div>
                      {s.visioUrl && (
                        <a
                          href={s.visioUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-[#00843D] text-white font-semibold"
                        >
                          Rejoindre
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <div className="flex items-center gap-3 text-[#C8252C]">
            <AlertTriangle className="w-8 h-8 shrink-0" />
            <div>
              <h1 className="text-lg font-bold text-slate-900">Paiement requis</h1>
              <p className="text-xs text-slate-600">
                Votre inscription est actuellement en attente de paiement.
              </p>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 flex justify-between text-xs font-semibold">
          <Link href={`/events/${reg.event.slug}`} className="text-[#00843D] hover:underline">
            Page de la manifestation
          </Link>
          <Link href="/registrations" className="text-slate-700 hover:underline">
            Mes inscriptions
          </Link>
        </div>
      </div>
    </div>
  );
}
