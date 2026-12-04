import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManageProgramme, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { hasPaidAuthorRegistration } from "@/lib/programme";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";
import { getSystemSettings } from "@/lib/settings";

const rg08Schema = z.object({
  mode: z.enum(["remind", "withdraw", "auto"]).default("auto"),
});

/**
 * RG-08: Accepted papers remain in programme only if at least one author is registered & paid
 * before paymentDeadlineDays (default J-15). Automatic reminder at J-7, automatic withdrawal at deadline.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      organizer: { select: { id: true, email: true } },
      submissions: {
        where: { status: { in: ["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"] } },
        include: { submittingUser: { select: { id: true, email: true, name: true } } },
      },
    },
  });

  if (!event) return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  if (!canManageProgramme(auth.user, event)) return forbiddenResponse();

  const body = await req.json().catch(() => ({}));
  const parsed = rg08Schema.safeParse(body);
  const mode = parsed.success ? parsed.data.mode : "auto";

  const settings = await getSystemSettings();
  const deadlineDays = event.paymentDeadlineDays || settings.paymentDeadlineDays;
  const deadlineDate = new Date(event.startDate.getTime() - deadlineDays * 86400000);
  const reminderDate = new Date(deadlineDate.getTime() - settings.paymentReminderDays * 86400000);
  const now = new Date();

  const unpaidSubmissions = [];
  for (const sub of event.submissions) {
    const paid = await hasPaidAuthorRegistration({
      eventId: event.id,
      submittingUserId: sub.submittingUserId,
      submittingUserEmail: sub.submittingUser.email,
      authorsJson: sub.authorsJson,
    });
    if (!paid) {
      unpaidSubmissions.push(sub);
    }
  }

  const effectiveMode =
    mode === "auto"
      ? now >= deadlineDate
        ? "withdraw"
        : now >= reminderDate
          ? "remind"
          : "remind"
      : mode;

  if (effectiveMode === "remind") {
    for (const sub of unpaidSubmissions) {
      await notifyUserAndEmail({
        userId: sub.submittingUserId,
        email: sub.submittingUser.email,
        title: `Rappel RG-08 (J-${settings.paymentReminderDays}) : Inscription requise [${sub.number}]`,
        message: `Votre communication acceptée "${sub.title}" (${sub.number}) risque d'être retirée du programme et du livre des résumés si aucun auteur ne règle son inscription avant le ${deadlineDate.toLocaleDateString("fr-FR")}.`,
        link: `/register/${event.slug}`,
      });
    }
    if (unpaidSubmissions.length > 0) {
      await notifyUserAndEmail({
        userId: event.organizer.id,
        email: event.organizer.email,
        title: `Rappel RG-08 : ${unpaidSubmissions.length} communication(s) acceptée(s) sans auteur payé`,
        message: `Communications concernées : ${unpaidSubmissions.map((s) => s.number).join(", ")}.`,
        link: `/admin/events/${event.id}/programme`,
      });
    }

    return NextResponse.json({
      action: "remind",
      unpaidCount: unpaidSubmissions.length,
      numbers: unpaidSubmissions.map((s) => s.number),
      deadlineDate,
    });
  }

  // Withdraw unpaid accepted submissions
  const withdrawnNumbers: string[] = [];
  for (const sub of unpaidSubmissions) {
    await prisma.submission.update({
      where: { id: sub.id },
      data: {
        status: "WITHDRAWN_UNPAID",
        withdrawnAt: now,
        withdrawnReason: `RG-08 : Aucun auteur inscrit et payé avant l'échéance (J-${deadlineDays}).`,
      },
    });
    await prisma.sessionPresentation.deleteMany({
      where: { submissionId: sub.id },
    });
    withdrawnNumbers.push(sub.number);

    await recordAudit({
      actorId: auth.user.id,
      action: "RG08_SUBMISSION_WITHDRAWN",
      entityType: "Submission",
      entityId: sub.id,
      before: { status: sub.status },
      after: { status: "WITHDRAWN_UNPAID" },
      reason: `Retrait automatique RG-08 (J-${deadlineDays})`,
    });

    await notifyUserAndEmail({
      userId: sub.submittingUserId,
      email: sub.submittingUser.email,
      title: `Retrait RG-08 du programme [${sub.number}] — ${event.title}`,
      message: `Conformément à la règle RG-08, votre communication "${sub.title}" (${sub.number}) a été retirée du programme et du livre des résumés faute d'inscription payée dans le délai imparti.`,
      link: `/submissions`,
    });
  }

  if (withdrawnNumbers.length > 0) {
    await notifyUserAndEmail({
      userId: event.organizer.id,
      email: event.organizer.email,
      title: `RG-08 : ${withdrawnNumbers.length} communication(s) retirée(s) du programme`,
      message: `Communications retirées : ${withdrawnNumbers.join(", ")}. Le programme et le livre des résumés ont été mis à jour.`,
      link: `/admin/events/${event.id}/programme`,
    });
  }

  revalidatePath(`/events/${event.slug}`);
  return NextResponse.json({
    action: "withdraw",
    withdrawnCount: withdrawnNumbers.length,
    numbers: withdrawnNumbers,
  });
}
