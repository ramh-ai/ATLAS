import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { toBlindSubmissionForReviewer } from "@/lib/double-blind";
import { getSignedDownloadUrl } from "@/lib/storage";

/**
 * RG-06: Returns strictly anonymized active assignments for the logged-in reviewer.
 * Zero author names, zero affiliations, zero original filenames.
 * PDFs are served via temporary signed URLs.
 */
export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const assignments = await prisma.reviewAssignment.findMany({
    where: {
      isActive: true,
      reviewerMember: { userId: auth.user.id },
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
          event: { select: { id: true, slug: true, title: true, submissionDeadline: true } },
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

  const blindAssignments = await Promise.all(
    assignments.map(async (a) => {
      const signedPdfUrl = await getSignedDownloadUrl(
        a.submission.fileKey,
        `manuscrit-${a.submission.number}.pdf`,
        600
      );
      return {
        id: a.id,
        assignedAt: a.assignedAt,
        dueDate: a.dueDate,
        remindedAt: a.remindedAt,
        completedAt: a.completedAt,
        event: a.submission.event,
        submission: toBlindSubmissionForReviewer(a.submission, signedPdfUrl),
        review: a.review,
      };
    })
  );

  return NextResponse.json({ assignments: blindAssignments });
}
