import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  canManageEvent,
  canReadEventsAdmin,
  forbiddenResponse,
  getEventCommitteeMember,
  requireAuth,
} from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { notifyUserAndEmail } from "@/lib/email";

const patchEventSchema = z.object({
  title: z.string().min(4).optional(),
  titleEn: z.string().nullable().optional(),
  type: z.enum(["NATIONAL_CONF", "INTERNATIONAL_CONF", "STUDY_DAY", "WORKSHOP", "SEMINAR"]).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  submissionDeadline: z.string().nullable().optional(),
  venue: z.string().min(2).optional(),
  objectives: z.string().min(10).optional(),
  objectivesEn: z.string().nullable().optional(),
  estimatedBudget: z.coerce.number().min(0).optional(),
  reviewersPerSubmission: z.coerce.number().int().min(1).max(6).optional(),
  callOpen: z.boolean().optional(),
  callGuidelines: z.string().nullable().optional(),
  feePresenter: z.coerce.number().min(0).optional(),
  feeListener: z.coerce.number().min(0).optional(),
  feeStudent: z.coerce.number().min(0).optional(),
  action: z.enum(["save", "submit"]).optional(),
  newThemeTitle: z.string().min(2).optional(),
  newThemeTitleEn: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const committeeMember = await getEventCommitteeMember(auth.user.id, id);

  if (!canReadEventsAdmin(auth.user.globalRole) && !committeeMember) {
    return forbiddenResponse();
  }

  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      organizer: { select: { id: true, name: true, email: true, affiliation: true, globalRole: true } },
      validations: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: { id: true, name: true, email: true, globalRole: true } } },
      },
      themes: { orderBy: { sortOrder: "asc" } },
      committee: {
        orderBy: [{ role: "asc" }, { invitedAt: "asc" }],
      },
      _count: { select: { submissions: true, registrations: true, documents: true } },
    },
  });

  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }

  const auditLogs = await prisma.auditLog.findMany({
    where: { entityType: "Event", entityId: event.id },
    orderBy: { createdAt: "desc" },
    take: 25,
    include: { actor: { select: { name: true, globalRole: true } } },
  });

  return NextResponse.json({ event, auditLogs });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }

  if (!canManageEvent(auth.user, event)) {
    return forbiddenResponse("Vous n'avez pas les droits de modification sur cette manifestation.");
  }

  const body = await req.json();
  const parsed = patchEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Données invalides." },
      { status: 400 }
    );
  }

  const d = parsed.data;

  if (d.newThemeTitle) {
    const count = await prisma.theme.count({ where: { eventId: event.id } });
    await prisma.theme.create({
      data: {
        eventId: event.id,
        title: d.newThemeTitle.trim(),
        titleEn: d.newThemeTitleEn?.trim() || null,
        sortOrder: count + 1,
      },
    });
  }

  let nextStatus = event.status;
  let nextSubmittedAt = event.submittedAt;
  if (d.action === "submit") {
    if (!["DRAFT", "N2_REFUSED", "N3_REFUSED"].includes(event.status)) {
      return NextResponse.json(
        { error: "Seul un dossier en brouillon ou refusé peut être soumis." },
        { status: 400 }
      );
    }
    nextStatus = "SUBMITTED";
    nextSubmittedAt = new Date();
  }

  // Call can only be opened after N3 publication
  let nextCallOpen = d.callOpen;
  if (d.callOpen === true && event.status !== "PUBLISHED") {
    return NextResponse.json(
      { error: "L'appel à communications ne peut être ouvert qu'après validation N3 et publication." },
      { status: 400 }
    );
  }

  const updated = await prisma.event.update({
    where: { id: event.id },
    data: {
      title: d.title ?? event.title,
      titleEn: d.titleEn !== undefined ? d.titleEn : event.titleEn,
      type: d.type ?? event.type,
      startDate: d.startDate ? new Date(d.startDate) : event.startDate,
      endDate: d.endDate ? new Date(d.endDate) : event.endDate,
      submissionDeadline:
        d.submissionDeadline !== undefined
          ? d.submissionDeadline
            ? new Date(d.submissionDeadline)
            : null
          : event.submissionDeadline,
      venue: d.venue ?? event.venue,
      objectives: d.objectives ?? event.objectives,
      objectivesEn: d.objectivesEn !== undefined ? d.objectivesEn : event.objectivesEn,
      estimatedBudget: d.estimatedBudget ?? event.estimatedBudget,
      reviewersPerSubmission: d.reviewersPerSubmission ?? event.reviewersPerSubmission,
      callOpen: nextCallOpen !== undefined ? nextCallOpen : event.callOpen,
      callGuidelines: d.callGuidelines !== undefined ? d.callGuidelines : event.callGuidelines,
      feePresenter: d.feePresenter ?? event.feePresenter,
      feeListener: d.feeListener ?? event.feeListener,
      feeStudent: d.feeStudent ?? event.feeStudent,
      status: nextStatus,
      submittedAt: nextSubmittedAt,
    },
    include: { themes: { orderBy: { sortOrder: "asc" } } },
  });

  if (d.action === "submit") {
    await recordAudit({
      actorId: auth.user.id,
      action: "EVENT_SUBMITTED",
      entityType: "Event",
      entityId: event.id,
      metadata: { previousStatus: event.status },
    });
    const deans = await prisma.user.findMany({ where: { globalRole: "N2" } });
    await Promise.all(
      deans.map((dean) =>
        notifyUserAndEmail({
          userId: dean.id,
          email: dean.email,
          title: `Dossier soumis pour validation N2 : ${updated.title}`,
          message: `${auth.user.name} a (re)soumis le dossier "${updated.title}" pour examen N2.`,
          link: `/admin/events/${updated.id}`,
        })
      )
    );
  }

  return NextResponse.json({ event: updated });
}
