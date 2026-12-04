import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canValidateEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { notifyUserAndEmail } from "@/lib/email";

const validateSchema = z.object({
  level: z.enum(["N2", "N3"]),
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
  if (!canValidateEvent(auth.user.globalRole, d.level)) {
    return forbiddenResponse(`Seul le rôle ${d.level} peut effectuer cette validation.`);
  }

  const event = await prisma.event.findUnique({
    where: { id },
    include: { organizer: true },
  });
  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }

  if (d.level === "N2" && event.status !== "SUBMITTED") {
    return NextResponse.json(
      { error: "La validation N2 requiert le statut 'Soumis (attente N2)'." },
      { status: 400 }
    );
  }
  if (d.level === "N3" && event.status !== "N2_APPROVED") {
    return NextResponse.json(
      { error: "La validation N3 requiert une validation N2 préalable." },
      { status: 400 }
    );
  }

  if (d.level === "N3" && d.decision === "APPROVED") {
    if (!d.budgetCode?.trim() || !d.allocatedResources?.trim()) {
      return NextResponse.json(
        { error: "Le code budgétaire et les ressources allouées sont obligatoires pour la validation N3." },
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
  let publishedAt = event.publishedAt;
  let callOpen = event.callOpen;

  if (d.level === "N2") {
    nextStatus = d.decision === "APPROVED" ? "N2_APPROVED" : "N2_REFUSED";
  } else {
    if (d.decision === "APPROVED") {
      nextStatus = "PUBLISHED";
      publishedAt = new Date();
      callOpen = true;
    } else {
      nextStatus = "N3_REFUSED";
    }
  }

  const updatedEvent = await prisma.event.update({
    where: { id: event.id },
    data: {
      status: nextStatus,
      publishedAt,
      callOpen,
      allocatedBudget:
        d.level === "N3" && d.decision === "APPROVED"
          ? (d.allocatedBudget ?? event.estimatedBudget)
          : event.allocatedBudget,
      budgetCode:
        d.level === "N3" && d.decision === "APPROVED" ? d.budgetCode?.trim() : event.budgetCode,
      resourcesAllocated:
        d.level === "N3" && d.decision === "APPROVED"
          ? d.allocatedResources?.trim()
          : event.resourcesAllocated,
    },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: `VALIDATION_${d.level}_${d.decision}`,
    entityType: "Event",
    entityId: event.id,
    metadata: {
      opinion: d.opinion,
      budgetCode: d.budgetCode,
      allocatedResources: d.allocatedResources,
    },
  });

  if (d.level === "N2" && d.decision === "APPROVED") {
    const rectoratUsers = await prisma.user.findMany({ where: { globalRole: "N3" } });
    await Promise.all(
      rectoratUsers.map((r) =>
        notifyUserAndEmail({
          userId: r.id,
          email: r.email,
          title: `Dossier validé N2 — Attente validation finale N3 : ${event.title}`,
          message: `Le Doyen (${auth.user.name}) a validé la manifestation "${event.title}". Avis : "${d.opinion}".`,
          link: `/admin/events/${event.id}`,
        })
      )
    );
  }

  if (d.decision === "REFUSED") {
    await notifyUserAndEmail({
      userId: event.organizerId,
      email: event.organizer.email,
      title: `Dossier renvoyé (${d.level} Refus) : ${event.title}`,
      message: `Votre proposition "${event.title}" a été refusée au niveau ${d.level}. Motif : "${d.opinion}". Vous pouvez la modifier et la soumettre à nouveau.`,
      link: `/admin/events/${event.id}`,
    });
  } else if (d.level === "N3" && d.decision === "APPROVED") {
    await notifyUserAndEmail({
      userId: event.organizerId,
      email: event.organizer.email,
      title: `Manifestation validée N3 et publiée : ${event.title}`,
      message: `Le Rectorat a validé votre manifestation avec le code budgétaire ${d.budgetCode}. La page publique est désormais en ligne.`,
      link: `/events/${event.slug}`,
    });
    revalidatePath(`/events/${event.slug}`);
    revalidatePath("/");
  }

  return NextResponse.json({ event: updatedEvent, validation });
}
