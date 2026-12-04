import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { toBlindSubmissionForReviewer } from "@/lib/double-blind";

/**
 * CO04: Returns strictly anonymized assignments for the logged-in reviewer.
 * Zero author names, zero affiliations, zero original filenames.
 */
export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const assignments = await prisma.reviewAssignment.findMany({
    where: { reviewerMember: { userId: auth.user.id } },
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
          event: { select: { id: true, slug: true, title: true, submissionDeadline: true } },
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

  const blindAssignments = assignments.map((a) => ({
    id: a.id,
    assignedAt: a.assignedAt,
    remindedAt: a.remindedAt,
    completedAt: a.completedAt,
    event: a.submission.event,
    submission: toBlindSubmissionForReviewer(a.submission),
    review: a.review,
  }));

  return NextResponse.json({ assignments: blindAssignments });
}
