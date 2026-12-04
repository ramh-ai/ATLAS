import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManageEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { toAnonymizedReviewsForAuthor } from "@/lib/double-blind";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";

const decisionSchema = z.object({
  decision: z.enum(["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER", "REJECTED", "MINOR_REVISION"]),
  decisionComment: z.string().min(3, "Commentaire de décision requis"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const submission = await prisma.submission.findUnique({
    where: { id },
    include: {
      event: true,
      submittingUser: true,
      reviews: {
        orderBy: { submittedAt: "asc" },
        select: {
          id: true,
          criteriaScoresJson: true,
          overallScore: true,
          recommendation: true,
          authorComment: true,
          submittedAt: true,
        },
      },
    },
  });

  if (!submission) {
    return NextResponse.json({ error: "Soumission introuvable." }, { status: 404 });
  }

  const presidentMember = await prisma.committeeMember.findFirst({
    where: { eventId: submission.eventId, userId: auth.user.id, role: "PRESIDENT" },
  });

  if (!presidentMember && !canManageEvent(auth.user, submission.event)) {
    return forbiddenResponse("Seul le Président du comité ou l'organisateur peut statuer.");
  }

  const body = await req.json();
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Décision invalide." },
      { status: 400 }
    );
  }

  const updated = await prisma.submission.update({
    where: { id: submission.id },
    data: {
      status: parsed.data.decision,
      decisionAt: new Date(),
      decisionById: auth.user.id,
      decisionComment: parsed.data.decisionComment.trim(),
    },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: `SUBMISSION_DECISION_${parsed.data.decision}`,
    entityType: "Submission",
    entityId: submission.id,
    before: { status: submission.status },
    after: { status: parsed.data.decision },
    reason: parsed.data.decisionComment.trim(),
    metadata: { number: submission.number, comment: parsed.data.decisionComment },
  });

  // RG-07: Anonymized review report (NO reviewer names, NO confidential comments)
  const anonymized = toAnonymizedReviewsForAuthor(submission.reviews);
  const reportText = anonymized
    .map(
      (r) =>
        `• ${r.evaluatorLabel} — Note : ${r.overallScore}/20 (${r.recommendation || "Avis"})\n  Commentaire : ${r.authorComment}`
    )
    .join("\n");

  const statusFr =
    parsed.data.decision === "ACCEPTED_ORAL"
      ? "ACCEPTÉE (ORAL)"
      : parsed.data.decision === "ACCEPTED_POSTER"
        ? "ACCEPTÉE (POSTER)"
        : parsed.data.decision === "ACCEPTED"
          ? "ACCEPTÉE"
          : parsed.data.decision === "MINOR_REVISION"
            ? "RÉVISION MINEURE REQUISE"
            : "REJETÉE";

  await notifyUserAndEmail({
    userId: submission.submittingUserId,
    email: submission.submittingUser.email,
    title: `Décision du comité [${submission.number}] : ${statusFr}`,
    message: `Concernant votre communication "${submission.title}" (${submission.number}) :\n\nDécision : ${statusFr}\nMotif du comité : ${parsed.data.decisionComment}\n\nRapport anonymisé des évaluateurs :\n${reportText || "Aucune grille soumise."}`,
    link: `/submissions`,
  });

  revalidatePath(`/events/${submission.event.slug}`);

  return NextResponse.json({ submission: updated });
}
