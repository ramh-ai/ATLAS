import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { toBlindSubmissionForReviewer } from "@/lib/double-blind";
import { ReviewerSpaceClient } from "./ReviewerSpaceClient";

export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const committeeMemberships = await prisma.committeeMember.findMany({
    where: { userId: user.id },
    include: { event: { select: { id: true, slug: true, title: true } } },
  });

  const assignments = await prisma.reviewAssignment.findMany({
    where: { reviewerMember: { userId: user.id } },
    orderBy: { assignedAt: "desc" },
    include: {
      submission: {
        select: {
          id: true,
          eventId: true,
          number: true,
          title: true,
          abstract: true,
          keywords: true,
          version: true,
          status: true,
          createdAt: true,
          theme: { select: { id: true, title: true, titleEn: true } },
          event: { select: { id: true, slug: true, title: true } },
        },
      },
      review: {
        select: {
          id: true,
          criteriaScoresJson: true,
          overallScore: true,
          authorComment: true,
          confidentialComment: true,
          submittedAt: true,
        },
      },
    },
  });

  // CO04: Strictly blind projection before serializing to client
  const blindItems = assignments.map((a) => ({
    id: a.id,
    assignedAt: a.assignedAt.toISOString(),
    remindedAt: a.remindedAt?.toISOString() ?? null,
    completedAt: a.completedAt?.toISOString() ?? null,
    event: a.submission.event,
    submission: toBlindSubmissionForReviewer(a.submission),
    review: a.review
      ? {
          id: a.review.id,
          criteriaScoresJson: a.review.criteriaScoresJson as {
            originality: number;
            methodology: number;
            relevance: number;
            clarity: number;
          },
          overallScore: a.review.overallScore,
          authorComment: a.review.authorComment,
          confidentialComment: a.review.confidentialComment || "",
          submittedAt: a.review.submittedAt.toISOString(),
        }
      : null,
  }));

  const presidentEvents = committeeMemberships
    .filter((m) => m.role === "PRESIDENT")
    .map((m) => m.event);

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
      title="Espace Évaluateur & Comité (CO04 / CO05)"
      subtitle="Évaluation en double-aveugle : les identités et affiliations des auteurs sont strictement masquées"
    >
      <ReviewerSpaceClient
        assignments={JSON.parse(JSON.stringify(blindItems))}
        presidentEvents={presidentEvents}
      />
    </AppShell>
  );
}
