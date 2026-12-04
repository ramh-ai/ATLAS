import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, requireAuth } from "@/lib/rbac";
import { selectReviewersForSubmission, type AuthorEntry } from "@/lib/review-assignment";
import { getSystemSettings } from "@/lib/settings";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";

const conflictSchema = z.object({
  reason: z.string().min(5, "Motif du conflit d'intérêt requis (min. 5 caractères)"),
});

/**
 * RG-06: Reviewer declares a conflict of interest -> automatic replacement without human intervention.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ assignmentId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { assignmentId } = await context.params;
  const assignment = await prisma.reviewAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      reviewerMember: true,
      submission: {
        include: {
          event: { include: { committee: true } },
          submittingUser: { select: { id: true, email: true } },
          assignments: true,
        },
      },
    },
  });

  if (!assignment) {
    return NextResponse.json({ error: "Affectation introuvable." }, { status: 404 });
  }
  if (assignment.reviewerMember.userId !== auth.user.id) {
    return forbiddenResponse("Cette affectation ne vous appartient pas.");
  }
  if (!assignment.isActive) {
    return NextResponse.json({ error: "Conflit déjà déclaré sur cette affectation." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = conflictSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Motif invalide." },
      { status: 400 }
    );
  }

  const settings = await getSystemSettings();
  const sub = assignment.submission;
  const event = sub.event;

  const evaluators = event.committee.filter((m) => m.role === "EVALUATOR");
  const activeLoads = await prisma.reviewAssignment.groupBy({
    by: ["reviewerMemberId"],
    where: { isActive: true, submission: { eventId: event.id } },
    _count: true,
  });
  const loadMap = new Map<string, number>();
  for (const ev of evaluators) loadMap.set(ev.id, 0);
  for (const row of activeLoads) loadMap.set(row.reviewerMemberId, row._count);

  const authors = (Array.isArray(sub.authorsJson) ? sub.authorsJson : []) as unknown as AuthorEntry[];
  const excludedMemberIds = sub.assignments.map((a) => a.reviewerMemberId);

  const [replacement] = selectReviewersForSubmission({
    authors,
    submittingUserId: sub.submittingUserId,
    submittingUserEmail: sub.submittingUser.email,
    candidates: evaluators.map((ev) => ({
      id: ev.id,
      userId: ev.userId,
      email: ev.email,
      name: ev.name,
      affiliation: ev.affiliation,
      currentLoad: loadMap.get(ev.id) ?? 0,
    })),
    alreadyAssignedIds: excludedMemberIds,
    count: 1,
  });

  let newAssignment = null;
  if (replacement) {
    const dueDate = new Date(Date.now() + settings.reviewDelayDays * 86400000);
    newAssignment = await prisma.reviewAssignment.create({
      data: {
        submissionId: sub.id,
        reviewerMemberId: replacement.id,
        dueDate,
      },
    });
  }

  await prisma.reviewAssignment.update({
    where: { id: assignment.id },
    data: {
      isActive: false,
      conflictDeclaredAt: new Date(),
      conflictReason: parsed.data.reason.trim(),
      replacedByAssignmentId: newAssignment?.id ?? null,
    },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: "REVIEW_CONFLICT_AUTO_REPLACED",
    entityType: "Submission",
    entityId: sub.id,
    before: { reviewerMemberId: assignment.reviewerMemberId },
    after: { replacedByMemberId: replacement?.id ?? null, newAssignmentId: newAssignment?.id ?? null },
    reason: parsed.data.reason.trim(),
  });

  if (replacement) {
    await notifyUserAndEmail({
      userId: replacement.userId,
      email: replacement.email,
      title: `Nouvelle évaluation assignée (remplacement COI) [${sub.number}] — ${event.title}`,
      message: `La communication "${sub.title}" (${sub.number}) vous a été automatiquement réassignée pour évaluation en double-aveugle (échéance : ${settings.reviewDelayDays} jours).`,
      link: `/reviews`,
    });
  }

  const president = event.committee.find((m) => m.role === "PRESIDENT");
  if (president) {
    await notifyUserAndEmail({
      userId: president.userId,
      email: president.email,
      title: `Conflit d'intérêt remplacé automatiquement [${sub.number}]`,
      message: replacement
        ? `Un évaluateur a déclaré un conflit d'intérêt sur "${sub.number}". Le système a automatiquement réassigné un autre évaluateur sans conflit.`
        : `Un évaluateur a déclaré un conflit d'intérêt sur "${sub.number}", mais aucun autre évaluateur éligible sans conflit n'est disponible.`,
      link: `/admin/events/${event.id}/submissions`,
    });
  }

  return NextResponse.json({
    ok: true,
    replaced: Boolean(newAssignment),
    newAssignmentId: newAssignment?.id ?? null,
  });
}
