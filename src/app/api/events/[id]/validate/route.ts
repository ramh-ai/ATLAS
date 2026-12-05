import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canValidateEventForUser, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { notifyUserAndEmail } from "@/lib/email";
import {
  getNextValidationLevel,
  getValidationChain,
  isFinalValidationLevel,
} from "@/lib/event-rules";
import { notifyPublishedEventMatches, notifyPublishedSessionMatches } from "@/lib/discovery";

const validateSchema = z.object({
  level: z.enum(["N1_N4", "N2", "N3"]),
  decision: z.enum(["APPROVED", "REFUSED"]),
  opinion: z.string().min(5, "Avis motivé requis (min. 5 caractères)"),
  allocatedBudget: z.coerce.number().min(0).optional(),
  allocatedResources: z.string().optional(),
  budgetCode: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = validateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Données de validation invalides." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const event = await prisma.event.findUnique({
    where: { id },
    include: { organizer: true, organizingCommittee: true },
  });
  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }

  if (!canValidateEventForUser(auth.user, event, d.level)) {
    return forbiddenResponse(`Vous n'avez pas les droits de validation ${d.level} pour cette entité.`);
  }

  // Determine expected current level cleanly (supports legacy rows without currentValidationLevel)
  const chain = getValidationChain(event.type, event.organizingEntityType);
  const expectedLevel =
    event.currentValidationLevel ??
    (event.status === "SUBMITTED"
      ? chain[0]
      : event.status === "N1_APPROVED"
        ? "N2"
        : event.status === "N2_APPROVED"
          ? "N3"
          : null);

  if (!expectedLevel || expectedLevel !== d.level) {
    return NextResponse.json(
      {
        error: `Validation impossible au niveau ${d.level}. Niveau attendu : ${expectedLevel ?? "aucun (statut " + event.status + ")"}.`,
      },
      { status: 400 }
    );
  }

  const isFinal = isFinalValidationLevel(event.type, event.organizingEntityType, d.level);

  if (isFinal && d.decision === "APPROVED") {
    if (!d.budgetCode?.trim() || !d.allocatedResources?.trim()) {
      return NextResponse.json(
        {
          error: `Le code budgétaire et les ressources allouées sont obligatoires pour la validation finale (${d.level}).`,
        },
        { status: 400 }
      );
    }
  }

  const validation = await prisma.validation.create({
    data: {
      eventId: event.id,
      level: d.level,
      decision: d.decision,
      opinion: d.opinion.trim(),
      allocatedResources: d.allocatedResources?.trim() || null,
      budgetCode: d.budgetCode?.trim() || null,
      authorId: auth.user.id,
    },
  });

  let nextStatus = event.status;
  let nextLevel = event.currentValidationLevel;
  let publishedAt = event.publishedAt;
  let callOpen = event.callOpen;

  if (d.decision === "REFUSED") {
    nextStatus =
      d.level === "N1_N4" ? "N1_REFUSED" : d.level === "N2" ? "N2_REFUSED" : "N3_REFUSED";
    nextLevel = null;
  } else if (isFinal) {
    nextStatus = "PUBLISHED";
    nextLevel = null;
    publishedAt = new Date();
    callOpen = true;
  } else {
    nextStatus = d.level === "N1_N4" ? "N1_APPROVED" : "N2_APPROVED";
    nextLevel = getNextValidationLevel(event.type, event.organizingEntityType, d.level);
  }

  const updatedEvent = await prisma.event.update({
    where: { id: event.id },
    data: {
      status: nextStatus,
      currentValidationLevel: nextLevel,
      publishedAt,
      callOpen,
      allocatedBudget:
        isFinal && d.decision === "APPROVED"
          ? (d.allocatedBudget ?? event.estimatedBudget)
          : event.allocatedBudget,
      budgetCode:
        isFinal && d.decision === "APPROVED" ? d.budgetCode?.trim() : event.budgetCode,
      resourcesAllocated:
        isFinal && d.decision === "APPROVED"
          ? d.allocatedResources?.trim()
          : event.resourcesAllocated,
    },
  });

  // Ensure organizing volunteers get free registrations once published
  if (nextStatus === "PUBLISHED") {
    const volunteers = event.organizingCommittee.filter((m) => m.role === "VOLUNTEER");
    for (const vol of volunteers) {
      await prisma.registration.upsert({
        where: { eventId_email: { eventId: event.id, email: vol.email } },
        create: {
          eventId: event.id,
          userId: vol.userId,
          fullName: vol.name,
          email: vol.email,
          affiliation: vol.affiliation,
          category: "VOLUNTEER",
          attendanceMode: "IN_PERSON",
          feeAmount: 0,
          isExempt: true,
          gdprConsent: true,
          gdprConsentAt: new Date(),
          paymentStatus: "PAID",
          transactionRef: "EXEMPT-VOLUNTEER",
          idempotencyKey: `vol-reg-${event.id}-${vol.email}`,
          paidAt: new Date(),
        },
        update: {},
      });
    }
  }

  await recordAudit({
    actorId: auth.user.id,
    action: `VALIDATION_${d.level}_${d.decision}`,
    entityType: "Event",
    entityId: event.id,
    before: { status: event.status, currentValidationLevel: event.currentValidationLevel },
    after: {
      status: nextStatus,
      currentValidationLevel: nextLevel,
      budgetCode: updatedEvent.budgetCode,
    },
    reason: d.opinion.trim(),
    metadata: {
      level: d.level,
      decision: d.decision,
      budgetCode: d.budgetCode,
      allocatedResources: d.allocatedResources,
    },
  });

  if (d.decision === "REFUSED") {
    await notifyUserAndEmail({
      userId: event.organizerId,
      email: event.organizer.email,
      title: `Dossier renvoyé (${d.level} Refus) : ${event.title}`,
      message: `Votre proposition "${event.title}" a été refusée au niveau ${d.level}. Motif : "${d.opinion}". Vous pouvez la modifier et la soumettre à nouveau.`,
      link: `/admin/events/${event.id}`,
    });
  } else if (isFinal) {
    await notifyUserAndEmail({
      userId: event.organizerId,
      email: event.organizer.email,
      title: `Manifestation validée (${d.level}) et publiée : ${event.title}`,
      message: `Votre manifestation a reçu la validation finale (${d.level}) avec le code budgétaire ${d.budgetCode}. La page publique est désormais en ligne.`,
      link: `/events/${event.slug}`,
    });
    revalidatePath(`/events/${event.slug}`);
    revalidatePath("/");
    revalidatePath("/agenda");
    await notifyPublishedEventMatches(event.id);
    const sessionsToPublish = await prisma.session.findMany({
      where: { eventId: event.id, publishedAt: null },
      select: { id: true },
    });
    if (sessionsToPublish.length > 0) {
      await prisma.session.updateMany({
        where: { eventId: event.id, publishedAt: null },
        data: { publishedAt: updatedEvent.publishedAt ?? new Date() },
      });
      await Promise.all(sessionsToPublish.map((session) => notifyPublishedSessionMatches(session.id)));
    }
  } else if (nextLevel) {
    const nextUsers =
      nextLevel === "N3"
        ? await prisma.user.findMany({ where: { globalRole: "N3" } })
        : await prisma.user.findMany({
            where: {
              globalRole: "N2",
              ...(event.facultyId
                ? { OR: [{ facultyId: event.facultyId }, { facultyId: null }] }
                : {}),
            },
          });

    await Promise.all(
      nextUsers.map((u) =>
        notifyUserAndEmail({
          userId: u.id,
          email: u.email,
          title: `Dossier validé ${d.level} — Attente validation ${nextLevel} : ${event.title}`,
          message: `${auth.user.name} (${d.level}) a approuvé "${event.title}". Avis : "${d.opinion}".`,
          link: `/admin/events/${event.id}`,
        })
      )
    );
  }

  return NextResponse.json({ event: updatedEvent, validation });
}
