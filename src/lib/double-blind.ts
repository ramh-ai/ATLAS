import type { Review, Submission, Theme } from "@prisma/client";

/**
 * Server-side double-blind DTO projection for Reviewers (CO04):
 * NEVER exposes authorsJson, submittingUserId, submittingUser, or original fileName.
 */
export function toBlindSubmissionForReviewer(
  sub: Pick<
    Submission,
    "id" | "eventId" | "number" | "title" | "abstract" | "keywords" | "version" | "status" | "createdAt"
  > & { theme: Pick<Theme, "id" | "title" | "titleEn"> }
) {
  return {
    id: sub.id,
    eventId: sub.eventId,
    number: sub.number,
    title: sub.title,
    abstract: sub.abstract,
    keywords: sub.keywords,
    version: sub.version,
    status: sub.status,
    createdAt: sub.createdAt,
    theme: sub.theme,
    blindPdfUrl: `/api/submissions/${sub.id}/blind-pdf`,
    blindFileName: `manuscrit-${sub.number}.pdf`,
  };
}

/**
 * Server-side double-blind DTO projection for Authors (CO04 / CO07):
 * NEVER exposes reviewerMemberId, reviewer identity, affiliation, or confidentialComment.
 */
export function toAnonymizedReviewsForAuthor(
  reviews: Array<
    Pick<Review, "id" | "criteriaScoresJson" | "overallScore" | "authorComment" | "submittedAt">
  >
) {
  return reviews.map((rev, index) => ({
    id: rev.id,
    evaluatorLabel: `Évaluateur #${index + 1}`,
    criteriaScores: rev.criteriaScoresJson,
    overallScore: rev.overallScore,
    authorComment: rev.authorComment,
    submittedAt: rev.submittedAt,
  }));
}

export function computeWeightedScore(scores: {
  originality: number;
  methodology: number;
  relevance: number;
  clarity: number;
}): number {
  const weighted =
    scores.originality * 0.3 +
    scores.methodology * 0.3 +
    scores.relevance * 0.2 +
    scores.clarity * 0.2;
  return Math.round(weighted * 100) / 100;
}
