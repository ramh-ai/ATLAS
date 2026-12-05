import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { WorkflowTimeline, type TimelineStep } from "@/components/WorkflowTimeline";
import { InterestToggle } from "@/components/InterestToggle";
import { toAnonymizedReviewsForAuthor } from "@/lib/double-blind";
import { FilePlus2, FileText, RefreshCw } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function MySubmissionsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const committeeMemberships = await prisma.committeeMember.findMany({
    where: { userId: user.id },
    include: { event: { select: { id: true, slug: true, title: true } } },
  });

  const [submissions, savedSubmissions] = await Promise.all([
    prisma.submission.findMany({
      where: { submittingUserId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        event: { select: { id: true, slug: true, title: true, callOpen: true } },
        theme: { select: { title: true } },
        assignments: { select: { assignedAt: true, completedAt: true } },
        reviews: {
          orderBy: { submittedAt: "asc" },
          select: {
            id: true,
            criteriaScoresJson: true,
            overallScore: true,
            authorComment: true,
            submittedAt: true,
          },
        },
      },
    }),
    prisma.savedSubmission.findMany({
      where: { userId: user.id },
      select: { submissionId: true },
    }),
  ]);
  const savedSubmissionIds = new Set(savedSubmissions.map((saved) => saved.submissionId));

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
        committeeMemberships: committeeMemberships.map((m) => ({
          id: m.id,
          eventId: m.eventId,
          role: m.role,
          event: m.event,
        })),
      }}
      title="Mes soumissions (CO02 / W2)"
      subtitle="Suivez l'évaluation en double-aveugle et vos rapports anonymisés"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            {submissions.length} communication(s) déposée(s) avec votre compte.
          </p>
          <Link
            href="/submissions/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00843D] hover:bg-[#00662F] text-white text-sm font-semibold"
          >
            <FilePlus2 className="w-4 h-4" />
            Nouvelle soumission
          </Link>
        </div>

        {submissions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-slate-700 font-medium">Aucune communication déposée pour l&apos;instant.</p>
            <Link
              href="/submissions/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00843D] text-white text-xs font-semibold"
            >
              Déposer une communication
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {submissions.map((sub) => {
              const anonReviews = toAnonymizedReviewsForAuthor(sub.reviews);
              const firstAssign = sub.assignments[0]?.assignedAt;
              const allReviewsDone =
                sub.assignments.length > 0 && sub.assignments.every((a) => a.completedAt !== null);

              const w2Steps: TimelineStep[] = [
                {
                  label: "Dépôt & Accusé",
                  description: `Numéro ${sub.number} (v${sub.version})`,
                  state: "done",
                  timestamp: sub.createdAt,
                },
                {
                  label: "Affectation évaluateurs",
                  description: `${sub.assignments.length} évaluateur(s) sans conflit`,
                  state: sub.assignments.length > 0 ? "done" : "current",
                  timestamp: firstAssign,
                },
                {
                  label: "Évaluation double-aveugle",
                  description: `${sub.reviews.length}/${sub.assignments.length || 2} grille(s) soumise(s)`,
                  state: allReviewsDone
                    ? "done"
                    : sub.assignments.length > 0
                      ? "current"
                      : "upcoming",
                  timestamp: sub.reviews[sub.reviews.length - 1]?.submittedAt,
                },
                {
                  label: "Décision & Rapport",
                  description: sub.decisionComment || "En attente de décision du Président",
                  state: sub.decisionAt ? "done" : allReviewsDone ? "current" : "upcoming",
                  timestamp: sub.decisionAt,
                },
              ];

              return (
                <div id={sub.id} key={sub.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded bg-[#00843D] text-white font-mono text-xs font-bold">
                          {sub.number}
                        </span>
                        <StatusBadge status={sub.status} />
                        <span className="text-xs text-slate-500">Version {sub.version}</span>
                      </div>
                      <h2 className="text-lg font-bold text-slate-900">{sub.title}</h2>
                      <p className="text-xs text-slate-600">
                        {sub.event.title} • Thème : <strong>{sub.theme.title}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <InterestToggle
                        type="SUBMISSION"
                        itemId={sub.id}
                        initiallySaved={savedSubmissionIds.has(sub.id)}
                      />
                      <a
                        href={`/api/submissions/${sub.id}/blind-pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        PDF soumis
                      </a>
                      {sub.status === "MINOR_REVISION" && sub.event.callOpen && (
                        <Link
                          href={`/submissions/new?eventId=${sub.eventId}&parentSubmissionId=${sub.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-[#C8252C] text-white text-xs font-semibold"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Déposer version révisée (CO08)
                        </Link>
                      )}
                    </div>
                  </div>

                  <WorkflowTimeline title="Workflow W2 — Cycle d'évaluation" steps={w2Steps} />

                  {/* CO07 Anonymized Review Report */}
                  {anonReviews.length > 0 && (
                    <div className="border-t border-slate-200 pt-4 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        Rapport d&apos;évaluation anonymisé (CO07)
                      </h3>
                      <div className="grid md:grid-cols-2 gap-3">
                        {anonReviews.map((rev) => (
                          <div key={rev.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900">{rev.evaluatorLabel}</span>
                              <span className="px-2 py-0.5 rounded bg-blue-100 text-[#00662F] font-bold">
                                {rev.overallScore} / 20
                              </span>
                            </div>
                            <p className="text-slate-700 leading-relaxed">{rev.authorComment}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
