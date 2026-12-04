import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canCreateEvent, canReadEventsAdmin, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { notifyUserAndEmail } from "@/lib/email";

const themeInputSchema = z.object({
  title: z.string().min(2),
  titleEn: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
});

const createEventSchema = z
  .object({
    title: z.string().min(4, "Titre requis (min. 4 caractères)"),
    titleEn: z.string().optional().nullable(),
    type: z.enum(["NATIONAL_CONF", "INTERNATIONAL_CONF", "STUDY_DAY", "WORKSHOP", "SEMINAR"]),
    startDate: z.string().min(1, "Date de début requise"),
    endDate: z.string().min(1, "Date de fin requise"),
    submissionDeadline: z.string().optional().nullable(),
    venue: z.string().min(2, "Lieu requis"),
    objectives: z.string().min(10, "Objectifs requis (min. 10 caractères)"),
    objectivesEn: z.string().optional().nullable(),
    estimatedBudget: z.coerce.number().min(0, "Budget estimé positif requis"),
    reviewersPerSubmission: z.coerce.number().int().min(1).max(6).default(2),
    feePresenter: z.coerce.number().min(0).default(5000),
    feeListener: z.coerce.number().min(0).default(2500),
    feeStudent: z.coerce.number().min(0).default(1000),
    callGuidelines: z.string().optional().nullable(),
    accommodationQuota: z.coerce.number().int().min(0).default(0),
    themes: z.array(themeInputSchema).optional().default([]),
    action: z.enum(["draft", "submit"]).default("draft"),
  })
  .refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
    message: "La date de fin doit être postérieure ou égale à la date de début",
    path: ["endDate"],
  });

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (!canReadEventsAdmin(auth.user.globalRole)) {
    return forbiddenResponse("Le rôle A1 n'a pas accès à la gestion des manifestations.");
  }

  const events = await prisma.event.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      organizer: { select: { id: true, name: true, email: true, affiliation: true, globalRole: true } },
      validations: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: { name: true, globalRole: true } } },
      },
      _count: { select: { themes: true, committee: true, submissions: true, registrations: true } },
    },
  });

  return NextResponse.json({ events });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (!canCreateEvent(auth.user.globalRole)) {
    return forbiddenResponse("Seuls les profils A2, N4, N2 et N3 peuvent proposer une manifestation.");
  }

  try {
    const body = await req.json();
    const parsed = createEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Formulaire invalide", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const baseSlug = slugify(data.title) || "manifestation";
    const uniqueSuffix = Math.random().toString(36).slice(2, 6);
    const slug = `${baseSlug}-${uniqueSuffix}`;

    const isSubmitting = data.action === "submit";
    const status = isSubmitting ? "SUBMITTED" : "DRAFT";

    const event = await prisma.event.create({
      data: {
        slug,
        title: data.title.trim(),
        titleEn: data.titleEn?.trim() || null,
        type: data.type,
        status,
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        submissionDeadline: data.submissionDeadline ? new Date(data.submissionDeadline) : null,
        venue: data.venue.trim(),
        objectives: data.objectives.trim(),
        objectivesEn: data.objectivesEn?.trim() || null,
        estimatedBudget: data.estimatedBudget,
        reviewersPerSubmission: data.reviewersPerSubmission,
        feePresenter: data.feePresenter,
        feeListener: data.feeListener,
        feeStudent: data.feeStudent,
        callGuidelines: data.callGuidelines?.trim() || null,
        accommodationQuota: data.accommodationQuota,
        submittedAt: isSubmitting ? new Date() : null,
        organizerId: auth.user.id,
        themes: {
          create: data.themes.map((t, idx) => ({
            title: t.title.trim(),
            titleEn: t.titleEn?.trim() || null,
            description: t.description?.trim() || null,
            sortOrder: idx + 1,
          })),
        },
      },
      include: { themes: true },
    });

    await recordAudit({
      actorId: auth.user.id,
      action: isSubmitting ? "EVENT_SUBMITTED" : "EVENT_DRAFT_CREATED",
      entityType: "Event",
      entityId: event.id,
      metadata: { title: event.title, status: event.status },
    });

    if (isSubmitting) {
      const deans = await prisma.user.findMany({ where: { globalRole: "N2" } });
      await Promise.all(
        deans.map((d) =>
          notifyUserAndEmail({
            userId: d.id,
            email: d.email,
            title: `Nouvelle manifestation soumise pour validation N2 : ${event.title}`,
            message: `${auth.user.name} (${auth.user.affiliation}) a soumis la proposition "${event.title}". Veuillez émettre votre avis motivé N2.`,
            link: `/admin/events/${event.id}`,
          })
        )
      );
    }

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/events]", err);
    return NextResponse.json({ error: "Erreur lors de la création de la manifestation." }, { status: 500 });
  }
}
