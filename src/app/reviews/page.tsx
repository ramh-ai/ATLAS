import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { toBlindSubmissionForReviewer } from "@/lib/double-blind";
import { getSignedDownloadUrl } from "@/lib/storage";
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
    where: {
      isActive: true,
      reviewerMember: { userId: user.id },
    },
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
          presentationType: true,
          language: true,
          fileKey: true,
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
          recommendation: true,
          authorComment: true,
          confidentialComment: true,
          submittedAt: true,
        },
      },
    },
  });

  // Strictly blind projection + temporary signed PDF URL
  const blindItems = await Promise.all(
    assignments.map(async (a) => {
      const signedPdfUrl = await getSignedDownloadUrl(
        a.submission.fileKey,
        `manuscrit-${a.submission.number}.pdf`,
        600
      );
      return {
        id: a.id,
        assignedAt: a.assignedAt.toISOString(),
        dueDate: a.dueDate?.toISOString() ?? null,
        remindedAt: a.remindedAt?.toISOString() ?? null,
        completedAt: a.completedAt?.toISOString() ?? null,
        event: a.submission.event,
        submission: toBlindSubmissionForReviewer(a.submission, signedPdfUrl),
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
              recommendation: a.review.recommendation,
              authorComment: a.review.authorComment,
              confidentialComment: a.review.confidentialComment || "",
              submittedAt: a.review.submittedAt.toISOString(),
            }
          : null,
      };
    })
  );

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
      title="Espace Évaluateur & Comité (RG-06 / RG-07)"
      subtitle="Évaluation en double-aveugle : les identités et affiliations des auteurs sont strictement masquées"
    >
      <ReviewerSpaceClient
        assignments={JSON.parse(JSON.stringify(blindItems))}
        presidentEvents={presidentEvents}
      />
    </AppShell>
  );
}
