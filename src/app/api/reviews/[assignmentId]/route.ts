import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, requireAuth } from "@/lib/rbac";
import { computeWeightedScore } from "@/lib/double-blind";
import { recordAudit } from "@/lib/audit";

const reviewSchema = z.object({
  originality: z.coerce.number().min(0).max(20),
  methodology: z.coerce.number().min(0).max(20),
  relevance: z.coerce.number().min(0).max(20),
  clarity: z.coerce.number().min(0).max(20),
  authorComment: z.string().min(10, "Commentaire aux auteurs requis (min. 10 caractères)"),
  confidentialComment: z.string().optional().default(""),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { assignmentId } = await context.params;
  const assignment = await prisma.reviewAssignment.findUnique({
    where: { id: assignmentId },
    include: { reviewerMember: true, submission: true },
  });

  if (!assignment) {
    return NextResponse.json({ error: "Affectation d'évaluation introuvable." }, { status: 404 });
  }

  if (assignment.reviewerMember.userId !== auth.user.id) {
    return forbiddenResponse("Cette évaluation ne vous est pas attribuée.");
  }

  const body = await req.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Grille d'évaluation invalide." },
      { status: 400 }
    );
  }

  const criteriaScores = {
    originality: parsed.data.originality,
    methodology: parsed.data.methodology,
    relevance: parsed.data.relevance,
    clarity: parsed.data.clarity,
  };
  const overallScore = computeWeightedScore(criteriaScores);

  const review = await prisma.review.upsert({
    where: { assignmentId: assignment.id },
    create: {
      assignmentId: assignment.id,
      submissionId: assignment.submissionId,
      reviewerMemberId: assignment.reviewerMemberId,
      criteriaScoresJson: criteriaScores,
      overallScore,
      authorComment: parsed.data.authorComment.trim(),
      confidentialComment: parsed.data.confidentialComment?.trim() || null,
    },
    update: {
      criteriaScoresJson: criteriaScores,
      overallScore,
      authorComment: parsed.data.authorComment.trim(),
      confidentialComment: parsed.data.confidentialComment?.trim() || null,
      submittedAt: new Date(),
    },
  });

  await prisma.reviewAssignment.update({
    where: { id: assignment.id },
    data: { completedAt: new Date() },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: "REVIEW_SUBMITTED",
    entityType: "Submission",
    entityId: assignment.submissionId,
    metadata: { overallScore },
  });

  return NextResponse.json({ review });
}
