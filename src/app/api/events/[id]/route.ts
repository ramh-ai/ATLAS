import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  canManageEvent,
  canReadEventsAdmin,
  canViewEventPayments,
  forbiddenResponse,
  getEventCommitteeMember,
  requireAuth,
} from "@/lib/rbac";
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

const patchEventSchema = z.object({
  title: z.string().min(4).optional(),
  titleEn: z.string().nullable().optional(),
  type: z.enum(EVENT_TYPES).optional(),
  organizingEntityType: z.enum(["LAB", "DEPARTMENT", "FACULTY", "RECTORATE"]).optional(),
  facultyId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
  laboratoryId: z.string().nullable().optional(),
  format: z.enum(["IN_PERSON", "HYBRID", "ONLINE"]).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  submissionDeadline: z.string().nullable().optional(),
  venue: z.string().min(2).optional(),
  roomCode: z.string().nullable().optional(),
  objectives: z.string().min(10).optional(),
  objectivesEn: z.string().nullable().optional(),
  estimatedBudget: z.coerce.number().min(0).optional(),
  reviewersPerSubmission: z.coerce.number().int().min(1).max(6).optional(),
  capacityInPerson: z.coerce.number().int().min(1).optional(),
  callOpen: z.boolean().optional(),
  callGuidelines: z.string().nullable().optional(),
  scientificDomain: z.string().nullable().optional(),
  tagsJson: z.array(z.string().trim().min(1).max(191)).max(20).nullable().optional(),
  feePresenter: z.coerce.number().min(0).optional(),
  feeListener: z.coerce.number().min(0).optional(),
  feeStudent: z.coerce.number().min(0).optional(),
  feePresenterOnline: z.coerce.number().min(0).optional(),
  feeListenerOnline: z.coerce.number().min(0).optional(),
  feeStudentOnline: z.coerce.number().min(0).optional(),
  paymentDeadlineDays: z.coerce.number().int().min(1).max(90).optional(),
  action: z.enum(["save", "submit"]).optional(),
  reason: z.string().optional(),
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
      faculty: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      laboratory: { select: { id: true, code: true, name: true } },
      organizer: { select: { id: true, name: true, email: true, affiliation: true, globalRole: true } },
      validations: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: { id: true, name: true, email: true, globalRole: true } } },
      },
      themes: { orderBy: { sortOrder: "asc" } },
      committee: {
        orderBy: [{ role: "asc" }, { invitedAt: "asc" }],
      },
      organizingCommittee: {
        orderBy: [{ role: "asc" }, { invitedAt: "asc" }],
      },
      _count: { select: { submissions: true, registrations: true, documents: true, sessions: true } },
    },
  });

  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }

  const auditLogs = await prisma.auditLog.findMany({
    where: { entityType: "Event", entityId: event.id },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { actor: { select: { name: true, globalRole: true } } },
  });

  const canSeePayments = canViewEventPayments(auth.user, event, event.organizingCommittee);

  return NextResponse.json({
    event,
    auditLogs,
    canSeePayments,
    validationChain: getValidationChain(event.type, event.organizingEntityType),
  });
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
  const nextType = d.type ?? event.type;
  const nextEntityType = d.organizingEntityType ?? event.organizingEntityType;
  const nextFacultyId = d.facultyId !== undefined ? d.facultyId : event.facultyId;
  const nextRoomCode = d.roomCode !== undefined ? d.roomCode : event.roomCode;
  const nextStart = d.startDate ? new Date(d.startDate) : event.startDate;
  const nextEnd = d.endDate ? new Date(d.endDate) : event.endDate;

  if (nextEnd < nextStart) {
    return NextResponse.json(
      { error: "La date de fin doit être postérieure ou égale à la date de début." },
      { status: 400 }
    );
  }

  const checks = await checkEventWarningsAndConflicts({
    eventId: event.id,
    type: nextType,
    facultyId: nextFacultyId,
    roomCode: nextRoomCode,
    startDate: nextStart,
    endDate: nextEnd,
  });

  if (checks.roomConflict) {
    return NextResponse.json(
      {
        error: `RG-04 : La salle ${checks.roomConflict.roomCode} est déjà occupée par "${checks.roomConflict.title}".`,
        roomConflict: checks.roomConflict,
      },
      { status: 409 }
    );
  }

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
  let nextValidationLevel = event.currentValidationLevel;

  if (d.action === "submit") {
    if (!["DRAFT", "N1_REFUSED", "N2_REFUSED", "N3_REFUSED"].includes(event.status)) {
      return NextResponse.json(
        { error: "Seul un dossier en brouillon ou refusé peut être soumis." },
        { status: 400 }
      );
    }
    if (!checks.notice.ok) {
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
    const chain = getValidationChain(nextType, nextEntityType);
    nextStatus = "SUBMITTED";
    nextSubmittedAt = new Date();
    nextValidationLevel = chain[0] ?? "N2";
  }

  if (d.callOpen === true && event.status !== "PUBLISHED") {
    return NextResponse.json(
      { error: "L'appel à communications ne peut être ouvert qu'après validation finale et publication." },
      { status: 400 }
    );
  }

  const feesChanged =
    (d.feePresenter !== undefined && d.feePresenter !== event.feePresenter) ||
    (d.feeListener !== undefined && d.feeListener !== event.feeListener) ||
    (d.feeStudent !== undefined && d.feeStudent !== event.feeStudent) ||
    (d.feePresenterOnline !== undefined && d.feePresenterOnline !== event.feePresenterOnline) ||
    (d.feeListenerOnline !== undefined && d.feeListenerOnline !== event.feeListenerOnline) ||
    (d.feeStudentOnline !== undefined && d.feeStudentOnline !== event.feeStudentOnline);

  const updated = await prisma.event.update({
    where: { id: event.id },
    data: {
      title: d.title ?? event.title,
      titleEn: d.titleEn !== undefined ? d.titleEn : event.titleEn,
      type: nextType,
      organizingEntityType: nextEntityType,
      facultyId: nextFacultyId,
      departmentId: d.departmentId !== undefined ? d.departmentId : event.departmentId,
      laboratoryId: d.laboratoryId !== undefined ? d.laboratoryId : event.laboratoryId,
      format: d.format ?? event.format,
      startDate: nextStart,
      endDate: nextEnd,
      submissionDeadline:
        d.submissionDeadline !== undefined
          ? d.submissionDeadline
            ? new Date(d.submissionDeadline)
            : null
          : event.submissionDeadline,
      venue: d.venue ?? event.venue,
      roomCode: nextRoomCode,
      objectives: d.objectives ?? event.objectives,
      objectivesEn: d.objectivesEn !== undefined ? d.objectivesEn : event.objectivesEn,
      estimatedBudget: d.estimatedBudget ?? event.estimatedBudget,
      reviewersPerSubmission: d.reviewersPerSubmission ?? event.reviewersPerSubmission,
      capacityInPerson: d.capacityInPerson ?? event.capacityInPerson,
      callOpen: d.callOpen !== undefined ? d.callOpen : event.callOpen,
      callGuidelines: d.callGuidelines !== undefined ? d.callGuidelines : event.callGuidelines,
      scientificDomain: d.scientificDomain !== undefined ? d.scientificDomain : event.scientificDomain,
      ...(d.tagsJson && d.tagsJson.length > 0 ? { tagsJson: d.tagsJson } : {}),
      feePresenter: d.feePresenter ?? event.feePresenter,
      feeListener: d.feeListener ?? event.feeListener,
      feeStudent: d.feeStudent ?? event.feeStudent,
      feePresenterOnline: d.feePresenterOnline ?? event.feePresenterOnline,
      feeListenerOnline: d.feeListenerOnline ?? event.feeListenerOnline,
      feeStudentOnline: d.feeStudentOnline ?? event.feeStudentOnline,
      paymentDeadlineDays: d.paymentDeadlineDays ?? event.paymentDeadlineDays,
      calendarWarningsJson: checks.calendarWarnings.length > 0 ? checks.calendarWarnings : undefined,
      overlapWarningsJson: checks.overlapWarnings.length > 0 ? checks.overlapWarnings : undefined,
      isOverlapFlagged: checks.overlapWarnings.length > 0,
      status: nextStatus,
      currentValidationLevel: nextValidationLevel,
      submittedAt: nextSubmittedAt,
    },
    include: { themes: { orderBy: { sortOrder: "asc" } } },
  });

  if (feesChanged) {
    await recordAudit({
      actorId: auth.user.id,
      action: "EVENT_FEES_UPDATED",
      entityType: "Event",
      entityId: event.id,
      before: {
        feePresenter: event.feePresenter,
        feeListener: event.feeListener,
        feeStudent: event.feeStudent,
        feePresenterOnline: event.feePresenterOnline,
        feeListenerOnline: event.feeListenerOnline,
        feeStudentOnline: event.feeStudentOnline,
      },
      after: {
        feePresenter: updated.feePresenter,
        feeListener: updated.feeListener,
        feeStudent: updated.feeStudent,
        feePresenterOnline: updated.feePresenterOnline,
        feeListenerOnline: updated.feeListenerOnline,
        feeStudentOnline: updated.feeStudentOnline,
      },
      reason: d.reason || "Modification des tarifs d'inscription (RG-13)",
    });
  }

  if (d.action === "submit") {
    await recordAudit({
      actorId: auth.user.id,
      action: "EVENT_SUBMITTED",
      entityType: "Event",
      entityId: event.id,
      before: { status: event.status },
      after: { status: updated.status, currentValidationLevel: nextValidationLevel },
      reason: d.reason || "Soumission pour validation hiérarchique",
    });

    const roleFilter =
      nextValidationLevel === "N3"
        ? { globalRole: "N3" as const }
        : nextValidationLevel === "N2"
          ? { globalRole: "N2" as const }
          : { globalRole: { in: ["N1", "N4"] as ("N1" | "N4")[] } };

    const validators = await prisma.user.findMany({ where: roleFilter });
    await Promise.all(
      validators.map((v) =>
        notifyUserAndEmail({
          userId: v.id,
          email: v.email,
          title: `Dossier soumis pour validation (${nextValidationLevel}) : ${updated.title}`,
          message: `${auth.user.name} a (re)soumis le dossier "${updated.title}" pour examen (${nextValidationLevel}).`,
          link: `/admin/events/${updated.id}`,
        })
      )
    );
  }

  return NextResponse.json({
    event: updated,
    warnings: {
      calendar: checks.calendarWarnings,
      overlap: checks.overlapWarnings,
    },
  });
}
