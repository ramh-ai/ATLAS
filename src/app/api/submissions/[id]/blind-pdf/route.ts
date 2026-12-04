import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canManageEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { readStoredBuffer } from "@/lib/storage";

/**
 * CO04: Serves manuscript PDF with strictly anonymized filename (`manuscrit-<number>.pdf`)
 * and no author metadata headers to reviewers, committee presidents, organizers, or the author.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const submission = await prisma.submission.findUnique({
    where: { id },
    include: { event: true },
  });
  if (!submission) {
    return NextResponse.json({ error: "Soumission introuvable." }, { status: 404 });
  }

  const isAuthor = submission.submittingUserId === auth.user.id;
  const isEventManager = canManageEvent(auth.user, submission.event);
  const committeeMember = await prisma.committeeMember.findFirst({
    where: { eventId: submission.eventId, userId: auth.user.id },
  });
  const isAssignedReviewer = committeeMember
    ? await prisma.reviewAssignment.findFirst({
        where: { submissionId: submission.id, reviewerMemberId: committeeMember.id },
      })
    : null;

  const isPresident = committeeMember?.role === "PRESIDENT";

  if (!isAuthor && !isEventManager && !isPresident && !isAssignedReviewer) {
    return forbiddenResponse("Accès interdit à ce manuscrit.");
  }

  try {
    const buffer = await readStoredBuffer(submission.fileKey);
    const blindName = `manuscrit-${submission.number}.pdf`;
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${blindName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Fichier PDF introuvable." }, { status: 404 });
  }
}
