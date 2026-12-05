import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { notifyUserAndEmail } from "@/lib/email";
import { hasPaidAuthorRegistration } from "@/lib/programme";
import { getSystemSettings } from "@/lib/settings";
import { getRg08AutomaticAction, getRg08Schedule } from "@/lib/rg08-schedule";

const ACCEPTED_STATUSES = ["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"] as const;

export type Rg08Mode = "auto" | "remind" | "withdraw";

export async function processRg08Event(params: {
  eventId: string;
  mode: Rg08Mode;
  actorId?: string | null;
  now?: Date;
}) {
  const event = await prisma.event.findUnique({
    where: { id: params.eventId },
    include: {
      organizer: { select: { id: true, email: true } },
      submissions: {
        where: { status: { in: [...ACCEPTED_STATUSES] } },
        include: { submittingUser: { select: { id: true, email: true } } },
      },
    },
  });
  if (!event) throw new Error("Manifestation introuvable.");

  const settings = await getSystemSettings();
  const deadlineDays = event.paymentDeadlineDays || settings.paymentDeadlineDays;
  const schedule = getRg08Schedule(
    event.startDate,
    deadlineDays,
    settings.paymentReminderDays
  );
  const now = params.now ?? new Date();
  const mode =
    params.mode === "auto"
      ? getRg08AutomaticAction(now, schedule)
      : params.mode;

  if (!mode) {
    return {
      action: "none" as const,
      unpaidCount: 0,
      withdrawnCount: 0,
      numbers: [] as string[],
      deadlineDate: schedule.deadlineDate,
    };
  }

  const unpaidSubmissions = [];
  for (const submission of event.submissions) {
    const hasPaidAuthor = await hasPaidAuthorRegistration({
      eventId: event.id,
      submittingUserId: submission.submittingUserId,
      submittingUserEmail: submission.submittingUser.email,
      authorsJson: submission.authorsJson,
    });
    if (!hasPaidAuthor) unpaidSubmissions.push(submission);
  }

  if (mode === "remind") {
    if (unpaidSubmissions.length === 0) {
      return {
        action: "remind" as const,
        unpaidCount: 0,
        withdrawnCount: 0,
        numbers: [] as string[],
        deadlineDate: schedule.deadlineDate,
      };
    }

    const claim = await prisma.event.updateMany({
      where: {
        id: event.id,
        OR: [
          { rg08ReminderSentFor: null },
          { rg08ReminderSentFor: { not: schedule.deadlineDate } },
        ],
      },
      data: { rg08ReminderSentFor: schedule.deadlineDate },
    });
    if (claim.count === 0) {
      return {
        action: "remind" as const,
        unpaidCount: 0,
        withdrawnCount: 0,
        numbers: [] as string[],
        deadlineDate: schedule.deadlineDate,
        alreadyReminded: true,
      };
    }

    try {
      await Promise.all(
        unpaidSubmissions.map((submission) =>
          notifyUserAndEmail({
            userId: submission.submittingUserId,
            email: submission.submittingUser.email,
            title: `Rappel RG-08 (J-${settings.paymentReminderDays}) : Inscription requise [${submission.number}]`,
            message: `Votre communication acceptée "${submission.title}" (${submission.number}) risque d'être retirée du programme et du livre des résumés si aucun auteur ne règle son inscription avant le ${schedule.deadlineDate.toLocaleDateString("fr-FR")}.`,
            link: `/register/${event.slug}`,
          })
        )
      );
      await notifyUserAndEmail({
        userId: event.organizer.id,
        email: event.organizer.email,
        title: `Rappel RG-08 : ${unpaidSubmissions.length} communication(s) acceptée(s) sans auteur payé`,
        message: `Communications concernées : ${unpaidSubmissions.map((submission) => submission.number).join(", ")}.`,
        link: `/admin/events/${event.id}/programme`,
      });
    } catch (error) {
      await prisma.event.updateMany({
        where: { id: event.id, rg08ReminderSentFor: schedule.deadlineDate },
        data: { rg08ReminderSentFor: null },
      });
      throw error;
    }

    await recordAudit({
      actorId: params.actorId,
      action: "RG08_AUTHOR_REMINDER_SENT",
      entityType: "Event",
      entityId: event.id,
      after: {
        deadlineDate: schedule.deadlineDate.toISOString(),
        submissionNumbers: unpaidSubmissions.map((submission) => submission.number),
      },
      reason: `Rappel RG-08 à J-${settings.paymentReminderDays}`,
    });

    return {
      action: "remind" as const,
      unpaidCount: unpaidSubmissions.length,
      withdrawnCount: 0,
      numbers: unpaidSubmissions.map((submission) => submission.number),
      deadlineDate: schedule.deadlineDate,
    };
  }

  const withdrawnNumbers: string[] = [];
  for (const submission of unpaidSubmissions) {
    const authors = Array.isArray(submission.authorsJson)
      ? (submission.authorsJson as Array<{ email?: string }>)
      : [];
    const authorEmails = [
      submission.submittingUser.email,
      ...authors.map((author) => author.email || ""),
    ]
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    const withdrawn = await prisma.$transaction(async (tx) => {
      const paidCount = await tx.registration.count({
        where: {
          eventId: event.id,
          paymentStatus: "PAID",
          OR: [
            { userId: submission.submittingUserId },
            { email: { in: authorEmails } },
          ],
        },
      });
      if (paidCount > 0) return false;

      const update = await tx.submission.updateMany({
        where: {
          id: submission.id,
          status: { in: [...ACCEPTED_STATUSES] },
        },
        data: {
          status: "WITHDRAWN_UNPAID",
          withdrawnAt: now,
          withdrawnReason: `RG-08 : Aucun auteur inscrit et payé avant l'échéance (J-${deadlineDays}).`,
        },
      });
      if (update.count === 0) return false;

      await tx.sessionPresentation.deleteMany({
        where: { submissionId: submission.id },
      });
      return true;
    });
    if (!withdrawn) continue;

    withdrawnNumbers.push(submission.number);
    await recordAudit({
      actorId: params.actorId,
      action: "RG08_SUBMISSION_WITHDRAWN",
      entityType: "Submission",
      entityId: submission.id,
      before: { status: submission.status },
      after: { status: "WITHDRAWN_UNPAID" },
      reason: `Retrait RG-08 (J-${deadlineDays})`,
    });

    await notifyUserAndEmail({
      userId: submission.submittingUserId,
      email: submission.submittingUser.email,
      title: `Retrait RG-08 du programme [${submission.number}] — ${event.title}`,
      message: `Conformément à la règle RG-08, votre communication "${submission.title}" (${submission.number}) a été retirée du programme et du livre des résumés faute d'inscription payée dans le délai imparti.`,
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
    revalidatePath(`/events/${event.slug}`);
  }

  return {
    action: "withdraw" as const,
    unpaidCount: unpaidSubmissions.length,
    withdrawnCount: withdrawnNumbers.length,
    numbers: withdrawnNumbers,
    deadlineDate: schedule.deadlineDate,
  };
}
