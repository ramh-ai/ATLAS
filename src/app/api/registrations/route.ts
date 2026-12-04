import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { canReadRegistrations, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const createRegSchema = z.object({
  eventId: z.string().min(1),
  fullName: z.string().min(2, "Nom complet requis"),
  email: z.string().email("Adresse e-mail invalide"),
  affiliation: z.string().min(2, "Établissement requis"),
  category: z.enum(["PRESENTER", "LISTENER", "STUDENT"]),
  attendanceMode: z.enum(["IN_PERSON", "ONLINE"]).default("IN_PERSON"),
  gdprConsent: z.boolean().refine((v) => v === true, {
    message: "Le consentement explicite au traitement des données personnelles (Loi 18-07) est obligatoire.",
  }),
  accommodationRequested: z.boolean().optional().default(false),
});

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const eventId = req.nextUrl.searchParams.get("eventId");
  if (eventId) {
    if (!canReadRegistrations(auth.user.globalRole)) {
      return forbiddenResponse();
    }
    const registrations = await prisma.registration.findMany({
      where: { eventId },
      orderBy: { createdAt: "desc" },
      include: {
        documents: true,
        transactions: { orderBy: { createdAt: "desc" } },
      },
    });
    return NextResponse.json({ registrations });
  }

  const registrations = await prisma.registration.findMany({
    where: {
      OR: [{ userId: auth.user.id }, { email: auth.user.email }],
    },
    orderBy: { createdAt: "desc" },
    include: {
      event: { select: { id: true, slug: true, title: true, startDate: true, endDate: true, venue: true } },
      documents: true,
      transactions: { orderBy: { createdAt: "desc" } },
    },
  });

  return NextResponse.json({ registrations });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    const body = await req.json();
    const parsed = createRegSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Formulaire d'inscription invalide." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const email = d.email.trim().toLowerCase();

    const event = await prisma.event.findUnique({ where: { id: d.eventId } });
    if (!event || event.status !== "PUBLISHED") {
      return NextResponse.json({ error: "Manifestation non ouverte aux inscriptions." }, { status: 404 });
    }

    const effectiveMode =
      event.format === "ONLINE"
        ? "ONLINE"
        : event.format === "IN_PERSON"
          ? "IN_PERSON"
          : d.attendanceMode;

    const feeMap =
      effectiveMode === "ONLINE"
        ? {
            PRESENTER: event.feePresenterOnline,
            LISTENER: event.feeListenerOnline,
            STUDENT: event.feeStudentOnline,
          }
        : {
            PRESENTER: event.feePresenter,
            LISTENER: event.feeListener,
            STUDENT: event.feeStudent,
          };
    const feeAmount = feeMap[d.category];

    // Check existing registration for (eventId, email) to prevent duplicates
    const existing = await prisma.registration.findUnique({
      where: { eventId_email: { eventId: event.id, email } },
    });

    if (existing) {
      if (existing.paymentStatus === "PAID") {
        return NextResponse.json(
          { error: "Une inscription déjà payée existe pour cette adresse e-mail.", registration: existing },
          { status: 409 }
        );
      }

      if (effectiveMode === "IN_PERSON" && existing.attendanceMode !== "IN_PERSON" && event.capacityInPerson > 0) {
        const currentInPerson = await prisma.registration.count({
          where: { eventId: event.id, attendanceMode: "IN_PERSON" },
        });
        if (currentInPerson >= event.capacityInPerson) {
          return NextResponse.json(
            {
              error: `Capacité maximale en présentiel atteinte (${event.capacityInPerson} places). Veuillez choisir le mode En ligne.`,
            },
            { status: 400 }
          );
        }
      }

      const onlineCheckinToken =
        effectiveMode === "ONLINE"
          ? existing.onlineCheckinToken || `online-${event.id.slice(-5)}-${Math.random().toString(36).slice(2, 10)}`
          : null;

      // Update category/details on existing pending registration (never creates duplicate!)
      const updated = await prisma.registration.update({
        where: { id: existing.id },
        data: {
          fullName: d.fullName.trim(),
          affiliation: d.affiliation.trim(),
          category: d.category,
          attendanceMode: effectiveMode,
          feeAmount,
          gdprConsent: true,
          gdprConsentAt: existing.gdprConsentAt ?? new Date(),
          onlineCheckinToken,
          userId: existing.userId ?? user?.id ?? null,
          accommodationRequested: d.accommodationRequested,
        },
      });
      return NextResponse.json({ registration: updated, reusedExisting: true }, { status: 200 });
    }

    // In-person capacity enforcement
    if (effectiveMode === "IN_PERSON" && event.capacityInPerson > 0) {
      const currentInPerson = await prisma.registration.count({
        where: { eventId: event.id, attendanceMode: "IN_PERSON" },
      });
      if (currentInPerson >= event.capacityInPerson) {
        return NextResponse.json(
          {
            error: `Capacité maximale en présentiel atteinte (${event.capacityInPerson} places). Les inscriptions en présentiel sont closes.`,
          },
          { status: 400 }
        );
      }
    }

    const onlineCheckinToken =
      effectiveMode === "ONLINE"
        ? `online-${event.id.slice(-5)}-${Math.random().toString(36).slice(2, 10)}`
        : null;

    const registration = await prisma.registration.create({
      data: {
        eventId: event.id,
        userId: user?.id ?? null,
        fullName: d.fullName.trim(),
        email,
        affiliation: d.affiliation.trim(),
        category: d.category,
        attendanceMode: effectiveMode,
        feeAmount,
        gdprConsent: true,
        gdprConsentAt: new Date(),
        paymentStatus: "PENDING",
        idempotencyKey: `reg-${event.id}-${email}`,
        onlineCheckinToken,
        accommodationRequested: d.accommodationRequested,
      },
    });

    await recordAudit({
      actorId: user?.id ?? null,
      action: "REGISTRATION_CREATED",
      entityType: "Registration",
      entityId: registration.id,
      after: { category: d.category, attendanceMode: effectiveMode, feeAmount, gdprConsent: true },
      metadata: { eventId: event.id, category: d.category, attendanceMode: effectiveMode, feeAmount },
    });

    return NextResponse.json({ registration }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/registrations]", err);
    return NextResponse.json({ error: "Erreur lors de l'inscription." }, { status: 500 });
  }
}
