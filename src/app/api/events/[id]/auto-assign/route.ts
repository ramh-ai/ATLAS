import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canManageEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { selectReviewersForSubmission, type AuthorEntry } from "@/lib/review-assignment";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      committee: true,
      submissions: {
        include: {
          submittingUser: { select: { id: true, email: true, affiliation: true } },
          assignments: true,
        },
      },
    },
  });

  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }

  const isPresident = event.committee.some(
    (m) => m.userId === auth.user.id && m.role === "PRESIDENT"
  );
  if (!isPresident && !canManageEvent(auth.user, event)) {
    return forbiddenResponse();
  }

  const targetCount = event.reviewersPerSubmission || 2;
  const evaluators = event.committee.filter((m) => m.role === "EVALUATOR");
  if (evaluators.length === 0) {
    return NextResponse.json(
      { error: "Aucun évaluateur disponible dans le comité scientifique." },
      { status: 400 }
    );
  }

  // Current load per evaluator
  const existingCounts = await prisma.reviewAssignment.groupBy({
    by: ["reviewerMemberId"],
    where: { submission: { eventId: event.id } },
    _count: true,
  });
  const loadMap = new Map<string, number>();
  for (const ev of evaluators) loadMap.set(ev.id, 0);
  for (const row of existingCounts) loadMap.set(row.reviewerMemberId, row._count);

  let createdAssignments = 0;
  const warnings: string[] = [];

  for (const sub of event.submissions) {
    const needed = targetCount - sub.assignments.length;
    if (needed <= 0) continue;

    const authors = (Array.isArray(sub.authorsJson) ? sub.authorsJson : []) as unknown as AuthorEntry[];
    const candidates = evaluators.map((ev) => ({
      id: ev.id,
      userId: ev.userId,
      email: ev.email,
      name: ev.name,
      affiliation: ev.affiliation,
      currentLoad: loadMap.get(ev.id) ?? 0,
    }));

    const selected = selectReviewersForSubmission({
      authors,
      submittingUserId: sub.submittingUserId,
      submittingUserEmail: sub.submittingUser.email,
      candidates,
      alreadyAssignedIds: sub.assignments.map((a) => a.reviewerMemberId),
      count: needed,
    });

    if (selected.length < needed) {
      warnings.push(
        `${sub.number} : ${selected.length}/${needed} évaluateur(s) éligible(s) sans conflit d'affiliation.`
      );
    }

    for (const chosen of selected) {
      await prisma.reviewAssignment.create({
        data: {
          submissionId: sub.id,
          reviewerMemberId: chosen.id,
        },
      });
      loadMap.set(chosen.id, (loadMap.get(chosen.id) ?? 0) + 1);
      createdAssignments++;

      // Notify evaluator WITHOUT exposing author identities (CO04)
      await notifyUserAndEmail({
        userId: chosen.userId,
        email: chosen.email,
        title: `Nouvelle évaluation assignée [${sub.number}] — ${event.title}`,
        message: `La communication "${sub.title}" (${sub.number}) vous a été assignée pour évaluation en double-aveugle.`,
        link: `/reviews`,
      });
    }

    if (sub.status === "SUBMITTED" && (sub.assignments.length + selected.length) > 0) {
      await prisma.submission.update({
        where: { id: sub.id },
        data: { status: "UNDER_REVIEW" },
      });
    }
  }

  await recordAudit({
    actorId: auth.user.id,
    action: "AUTO_ASSIGN_REVIEWERS",
    entityType: "Event",
    entityId: event.id,
    metadata: { createdAssignments, warnings },
  });

  return NextResponse.json({ createdAssignments, warnings });
}
