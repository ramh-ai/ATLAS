import type { PresentationType, Review, ReviewRecommendation, Submission, SubmissionLanguage, Theme } from "@prisma/client";

/**
 * Server-side double-blind DTO projection for Reviewers (RG-06):
 * NEVER exposes authorsJson, submittingUserId, submittingUser, or original fileName.
 */
export function toBlindSubmissionForReviewer(
  sub: Pick<
    Submission,
    "id" | "eventId" | "number" | "title" | "abstract" | "keywords" | "version" | "status" | "createdAt"
  > & {
    presentationType?: PresentationType;
    language?: SubmissionLanguage;
    theme: Pick<Theme, "id" | "title" | "titleEn">;
  },
  signedPdfUrl?: string
) {
  return {
    id: sub.id,
    eventId: sub.eventId,
    number: sub.number,
    title: sub.title,
    abstract: sub.abstract,
    keywords: sub.keywords,
    presentationType: sub.presentationType ?? "ORAL",
    language: sub.language ?? "FR",
    version: sub.version,
    status: sub.status,
    createdAt: sub.createdAt,
    theme: sub.theme,
    blindPdfUrl: signedPdfUrl || `/api/submissions/${sub.id}/blind-pdf`,
    blindFileName: `manuscrit-${sub.number}.pdf`,
  };
}

/**
 * Server-side double-blind DTO projection for Authors (RG-07):
 * NEVER exposes reviewerMemberId, reviewer identity, affiliation, or confidentialComment.
 */
export function toAnonymizedReviewsForAuthor(
  reviews: Array<
    Pick<Review, "id" | "criteriaScoresJson" | "overallScore" | "authorComment" | "submittedAt"> & {
      recommendation?: ReviewRecommendation;
    }
  >
) {
  return reviews.map((rev, index) => ({
    id: rev.id,
    evaluatorLabel: `Évaluateur #${index + 1}`,
    criteriaScores: rev.criteriaScoresJson,
    overallScore: rev.overallScore,
    recommendation: rev.recommendation,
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

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * RG-07: Detects divergence between evaluators on a submission
 * (score spread >= 4/20 or opposing accept/reject recommendations).
 */
export function detectReviewDivergence(
  reviews: Array<{ overallScore: number; recommendation?: ReviewRecommendation | string }>
): { hasDivergence: boolean; scoreSpread: number; reason: string | null } {
  if (reviews.length < 2) {
    return { hasDivergence: false, scoreSpread: 0, reason: null };
  }
  const scores = reviews.map((r) => r.overallScore);
  const spread = Math.round((Math.max(...scores) - Math.min(...scores)) * 100) / 100;

  const hasAccept = reviews.some(
    (r) => r.recommendation === "ACCEPT_ORAL" || r.recommendation === "ACCEPT_POSTER"
  );
  const hasReject = reviews.some((r) => r.recommendation === "REJECT");

  if (spread >= 4 || (hasAccept && hasReject)) {
    const reasons: string[] = [];
    if (spread >= 4) reasons.push(`écart de note de ${spread} pts`);
    if (hasAccept && hasReject) reasons.push("recommandations opposées (Acceptation vs Rejet)");
    return {
      hasDivergence: true,
      scoreSpread: spread,
      reason: `Divergence signalée (${reasons.join(" et ")}). Le président tranche sans 3e évaluation.`,
    };
  }

  return { hasDivergence: false, scoreSpread: spread, reason: null };
}
