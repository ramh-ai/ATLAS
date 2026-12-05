import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { EventType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { uploadBuffer } from "@/lib/storage";
import { isEventImageLibraryPath, validateEventImage } from "@/lib/event-image-library";
import { getSessionUser } from "@/lib/auth";
import { canCreateEvent, canReadEventsAdmin, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { notifyUserAndEmail } from "@/lib/email";
import { checkEventWarningsAndConflicts, getValidationChain } from "@/lib/event-rules";

const EVENT_TYPES = [
  "INTERNATIONAL_CONF",
  "NATIONAL_CONF",
  "INTERNATIONAL_COLLOQUIUM",
  "NATIONAL_COLLOQUIUM",
  "THEMATIC_SCHOOL",
  "STUDY_DAY",
  "SEMINAR",
  "WORKSHOP",
  "DOCTORAL_DAY",
  "ROUND_TABLE",
] as const;

const themeInputSchema = z.object({
  title: z.string().min(2),
  titleEn: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
});

const budgetItemSchema = z.object({
  label: z.string().min(2),
  amount: z.coerce.number().min(0),
});

const createEventSchema = z
  .object({
    title: z.string().min(4, "Titre requis (min. 4 caractères)"),
    titleEn: z.string().optional().nullable(),
    titleAr: z.string().optional().nullable(),
    type: z.enum(EVENT_TYPES),
    organizingEntityType: z.enum(["LAB", "DEPARTMENT", "FACULTY", "RECTORATE"]).default("LAB"),
    facultyId: z.string().optional().nullable(),
    departmentId: z.string().optional().nullable(),
    laboratoryId: z.string().optional().nullable(),
    format: z.enum(["IN_PERSON", "HYBRID", "ONLINE"]).default("IN_PERSON"),
    startDate: z.string().min(1, "Date de début requise"),
    endDate: z.string().min(1, "Date de fin requise"),
    submissionDeadline: z.string().optional().nullable(),
    venue: z.string().min(2, "Lieu requis"),
    roomCode: z.string().optional().nullable(),
    objectives: z.string().min(10, "Objectifs requis (min. 10 caractères)"),
    objectivesEn: z.string().optional().nullable(),
    estimatedBudget: z.coerce.number().min(0, "Budget estimé positif requis").optional(),
    budgetBreakdown: z.array(budgetItemSchema).optional().default([]),
    reviewersPerSubmission: z.coerce.number().int().min(1).max(6).default(2),
    capacityInPerson: z.coerce.number().int().min(1).default(150),
    feePresenter: z.coerce.number().min(0).default(5000),
    feeListener: z.coerce.number().min(0).default(2500),
    feeStudent: z.coerce.number().min(0).default(1000),
    feePresenterOnline: z.coerce.number().min(0).default(3000),
    feeListenerOnline: z.coerce.number().min(0).default(1500),
    feeStudentOnline: z.coerce.number().min(0).default(500),
    paymentDeadlineDays: z.coerce.number().int().min(1).max(90).default(15),
    callGuidelines: z.string().optional().nullable(),
    accommodationQuota: z.coerce.number().int().min(0).default(0),
    imageLibraryPath: z.string().refine(isEventImageLibraryPath, "Image de la bibliothèque invalide.").optional(),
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

async function getValidatorsForLevel(
  level: "N1_N4" | "N2" | "N3",
  facultyId?: string | null
) {
  if (level === "N3") {
    return prisma.user.findMany({ where: { globalRole: "N3" } });
  }
  if (level === "N2") {
    return prisma.user.findMany({
      where: {
        globalRole: "N2",
        ...(facultyId ? { OR: [{ facultyId }, { facultyId: null }] } : {}),
      },
    });
  }
  return prisma.user.findMany({
    where: {
      globalRole: { in: ["N1", "N4"] },
      ...(facultyId ? { OR: [{ facultyId }, { facultyId: null }] } : {}),
    },
  });
}

export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get("scope") || "admin";
  const facultyId = req.nextUrl.searchParams.get("facultyId") || undefined;
  const typeParam = req.nextUrl.searchParams.get("type") || undefined;
  const fromParam = req.nextUrl.searchParams.get("from") || undefined;
  const toParam = req.nextUrl.searchParams.get("to") || undefined;

  const where: Prisma.EventWhereInput = {};
  if (facultyId) where.facultyId = facultyId;
  if (typeParam && (EVENT_TYPES as readonly string[]).includes(typeParam)) {
    where.type = typeParam as EventType;
  }
  if (fromParam) where.endDate = { gte: new Date(fromParam) };
  if (toParam) where.startDate = { lte: new Date(toParam) };

  if (scope === "public") {
    where.status = "PUBLISHED";
    const events = await prisma.event.findMany({
      where,
      orderBy: { startDate: "asc" },
      select: {
        id: true,
        slug: true,
        title: true,
        titleEn: true,
        titleAr: true,
        type: true,
        format: true,
        status: true,
        startDate: true,
        endDate: true,
        submissionDeadline: true,
        venue: true,
        callOpen: true,
        faculty: { select: { id: true, code: true, name: true } },
        organizer: { select: { name: true, affiliation: true } },
        _count: { select: { themes: true, registrations: true } },
      },
    });
    return NextResponse.json({ events });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }
  if (!canReadEventsAdmin(user.globalRole)) {
    return forbiddenResponse("Le rôle A1 n'a pas accès à la gestion des manifestations.");
  }

  if (scope === "internal") {
    where.status = { in: ["SUBMITTED", "N1_APPROVED", "N2_APPROVED"] };
  }

  const events = await prisma.event.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      faculty: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      laboratory: { select: { id: true, code: true, name: true } },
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
    return forbiddenResponse("Seuls les profils A2, N1, N2, N3 et N4 peuvent proposer une manifestation.");
  }

  try {
    let body: unknown;
    let uploadedFile: File | null = null;
    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      const formData = await req.formData();
      const eventData = formData.get("event");
      if (typeof eventData !== "string") {
        return NextResponse.json({ error: "Données de manifestation manquantes." }, { status: 400 });
      }
      try {
        body = JSON.parse(eventData);
      } catch {
        return NextResponse.json({ error: "Données de manifestation invalides." }, { status: 400 });
      }

      const imageField = formData.get("image");
      if (imageField instanceof File) uploadedFile = imageField;
      else if (imageField !== null) {
        return NextResponse.json({ error: "Fichier image invalide." }, { status: 400 });
      }
      const imageLibraryPath = formData.get("imageLibraryPath");
      if (typeof imageLibraryPath === "string") {
        body = { ...(body as Record<string, unknown>), imageLibraryPath };
      }
    } else {
      body = await req.json();
    }

    const parsed = createEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Formulaire invalide", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (uploadedFile && data.imageLibraryPath) {
      return NextResponse.json({ error: "Choisissez une image ou téléversez un fichier, pas les deux." }, { status: 400 });
    }
    const validatedImage = uploadedFile ? await validateEventImage(uploadedFile) : null;
    if (validatedImage && "error" in validatedImage) {
      return NextResponse.json({ error: validatedImage.error }, { status: 400 });
    }
    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    const resolvedFacultyId = data.facultyId ?? auth.user.facultyId ?? null;
    const resolvedDeptId = data.departmentId ?? auth.user.departmentId ?? null;
    const resolvedLabId = data.laboratoryId ?? auth.user.laboratoryId ?? null;

    const checks = await checkEventWarningsAndConflicts({
      type: data.type,
      facultyId: resolvedFacultyId,
      roomCode: data.roomCode,
      startDate,
      endDate,
    });

    // RG-04: Blocking room conflict
    if (checks.roomConflict) {
      return NextResponse.json(
        {
          error: `RG-04 : La salle ${checks.roomConflict.roomCode} est déjà occupée sur ces dates par "${checks.roomConflict.title}".`,
          roomConflict: checks.roomConflict,
        },
        { status: 409 }
      );
    }

    const isSubmitting = data.action === "submit";

    // RG-14: Blocking minimum submission delay
    if (isSubmitting && !checks.notice.ok) {
      return NextResponse.json(
        {
          error: checks.notice.message,
          rule: "RG-14",
          requiredDays: checks.notice.requiredDays,
          actualDays: checks.notice.actualDays,
        },
        { status: 400 }
      );
    }

    const breakdownSum = data.budgetBreakdown.reduce((acc, item) => acc + item.amount, 0);
    const estimatedBudget = data.estimatedBudget ?? breakdownSum;

    const baseSlug = slugify(data.title) || "manifestation";
    const uniqueSuffix = Math.random().toString(36).slice(2, 6);
    const slug = `${baseSlug}-${uniqueSuffix}`;

    const chain = getValidationChain(data.type, data.organizingEntityType);
    const initialValidationLevel = isSubmitting ? chain[0] : null;
    const status = isSubmitting ? "SUBMITTED" : "DRAFT";
    let imageKey = data.imageLibraryPath ? `library:${data.imageLibraryPath}` : null;
    let imageContentType: string | null = null;
    if (validatedImage && !("error" in validatedImage)) {
      imageKey = `event-images/${randomUUID()}.${validatedImage.extension}`;
      imageContentType = validatedImage.contentType;
      await uploadBuffer(imageKey, validatedImage.buffer, imageContentType);
    }

    const event = await prisma.event.create({
      data: {
        slug,
        title: data.title.trim(),
        titleEn: data.titleEn?.trim() || null,
        titleAr: data.titleAr?.trim() || null,
        type: data.type,
        organizingEntityType: data.organizingEntityType,
        imageKey,
        imageContentType,
        facultyId: resolvedFacultyId,
        departmentId: resolvedDeptId,
        laboratoryId: resolvedLabId,
        format: data.format,
        status,
        currentValidationLevel: initialValidationLevel,
        startDate,
        endDate,
        submissionDeadline: data.submissionDeadline ? new Date(data.submissionDeadline) : null,
        venue: data.venue.trim(),
        roomCode: data.roomCode?.trim() || null,
        objectives: data.objectives.trim(),
        objectivesEn: data.objectivesEn?.trim() || null,
        estimatedBudget,
        budgetBreakdownJson: data.budgetBreakdown.length > 0 ? data.budgetBreakdown : undefined,
        reviewersPerSubmission: data.reviewersPerSubmission,
        capacityInPerson: data.capacityInPerson,
        feePresenter: data.feePresenter,
        feeListener: data.feeListener,
        feeStudent: data.feeStudent,
        feePresenterOnline: data.feePresenterOnline,
        feeListenerOnline: data.feeListenerOnline,
        feeStudentOnline: data.feeStudentOnline,
        paymentDeadlineDays: data.paymentDeadlineDays,
        callGuidelines: data.callGuidelines?.trim() || null,
        accommodationQuota: data.accommodationQuota,
        calendarWarningsJson: checks.calendarWarnings.length > 0 ? checks.calendarWarnings : undefined,
        overlapWarningsJson: checks.overlapWarnings.length > 0 ? checks.overlapWarnings : undefined,
        isOverlapFlagged: checks.overlapWarnings.length > 0,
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
      include: { themes: true, faculty: true },
    });

    await recordAudit({
      actorId: auth.user.id,
      action: isSubmitting ? "EVENT_SUBMITTED" : "EVENT_DRAFT_CREATED",
      entityType: "Event",
      entityId: event.id,
      after: { title: event.title, status: event.status, currentValidationLevel: initialValidationLevel },
      metadata: {
        title: event.title,
        status: event.status,
        validationChain: chain,
      },
    });

    if (isSubmitting && initialValidationLevel) {
      const validators = await getValidatorsForLevel(initialValidationLevel, resolvedFacultyId);
      const overlapNote =
        checks.overlapWarnings.length > 0
          ? ` ⚠️ Alerte RG-15 : chevauchement détecté dans la même faculté.`
          : "";
      await Promise.all(
        validators.map((v) =>
          notifyUserAndEmail({
            userId: v.id,
            email: v.email,
            title: `Nouvelle manifestation à valider (${initialValidationLevel}) : ${event.title}`,
            message: `${auth.user.name} (${auth.user.affiliation}) a soumis "${event.title}". Veuillez émettre votre avis motivé (${initialValidationLevel}).${overlapNote}`,
            link: `/admin/events/${event.id}`,
          })
        )
      );

      if (checks.overlapWarnings.length > 0) {
        await notifyUserAndEmail({
          userId: auth.user.id,
          email: auth.user.email,
          title: `Avertissement RG-15 — Chevauchement détecté : ${event.title}`,
          message: checks.overlapWarnings.map((w) => w.message).join("\n"),
          link: `/admin/events/${event.id}`,
        });
      }
    }

    return NextResponse.json(
      {
        event,
        validationChain: chain,
        warnings: {
          calendar: checks.calendarWarnings,
          overlap: checks.overlapWarnings,
          notice: checks.notice,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/events]", err);
    return NextResponse.json({ error: "Erreur lors de la création de la manifestation." }, { status: 500 });
  }
}
