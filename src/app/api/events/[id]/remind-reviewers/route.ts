import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canManageEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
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
    include: { committee: true },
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

  const pendingAssignments = await prisma.reviewAssignment.findMany({
    where: {
      isActive: true,
      completedAt: null,
      submission: { eventId: event.id },
    },
    include: {
      reviewerMember: true,
      submission: { select: { id: true, number: true, title: true } },
    },
  });

  let remindedCount = 0;
  for (const a of pendingAssignments) {
    await prisma.reviewAssignment.update({
      where: { id: a.id },
      data: { remindedAt: new Date() },
    });
    await notifyUserAndEmail({
      userId: a.reviewerMember.userId,
      email: a.reviewerMember.email,
      title: `Relance évaluation [${a.submission.number}] — ${event.title}`,
      message: `Rappel : votre évaluation pour la communication "${a.submission.title}" (${a.submission.number}) est attendue par le président du comité.`,
      link: `/reviews`,
    });
    remindedCount++;
  }

  await recordAudit({
    actorId: auth.user.id,
    action: "REVIEWERS_REMINDED",
    entityType: "Event",
    entityId: event.id,
    metadata: { remindedCount },
  });

  return NextResponse.json({ remindedCount });
}
