import type { User } from "@prisma/client";
import { prisma } from "./prisma";
import { canManageEvent, canViewEventPayments } from "./rbac";

const NATIONAL_INTL_TYPES = new Set([
  "INTERNATIONAL_CONF",
  "INTERNATIONAL_COLLOQUIUM",
  "NATIONAL_CONF",
  "NATIONAL_COLLOQUIUM",
  "THEMATIC_SCHOOL",
]);

export async function getOrganizerEventMetrics(
  user: Pick<User, "id" | "globalRole" | "facultyId" | "departmentId" | "laboratoryId">,
  eventId?: string
) {
  const events = await prisma.event.findMany({
    where: eventId ? { id: eventId } : undefined,
    orderBy: { startDate: "desc" },
    include: {
      faculty: { select: { id: true, code: true, name: true } },
      organizingCommittee: { select: { userId: true, role: true } },
      submissions: {
        select: {
          id: true,
          status: true,
          assignments: {
            where: { isActive: true },
            select: { id: true, completedAt: true },
          },
        },
      },
      registrations: {
        select: {
          id: true,
          category: true,
          paymentStatus: true,
          feeAmount: true,
          checkedInAt: true,
        },
      },
    },
  });

  const scopedEvents = events.filter((ev) => canManageEvent(user, ev));

  return scopedEvents.map((ev) => {
    const submissionsByStatus: Record<string, number> = {};
    let totalAssignments = 0;
    let completedAssignments = 0;

    for (const s of ev.submissions) {
      submissionsByStatus[s.status] = (submissionsByStatus[s.status] || 0) + 1;
      totalAssignments += s.assignments.length;
      completedAssignments += s.assignments.filter((a) => Boolean(a.completedAt)).length;
    }

    const registrationsByCategory: Record<string, number> = {
      PRESENTER: 0,
      LISTENER: 0,
      STUDENT: 0,
      INVITED: 0,
      VOLUNTEER: 0,
    };
    let paidCount = 0;
    let checkedInCount = 0;
    let revenueCollected = 0;

    for (const r of ev.registrations) {
      registrationsByCategory[r.category] = (registrationsByCategory[r.category] || 0) + 1;
      if (r.paymentStatus === "PAID") {
        paidCount++;
        revenueCollected += r.feeAmount;
      }
      if (r.checkedInAt) checkedInCount++;
    }

    const totalRegs = ev.registrations.length;
    const paymentRate = totalRegs > 0 ? Math.round((paidCount / totalRegs) * 100) : 0;
    const evaluationProgress =
      totalAssignments > 0 ? Math.round((completedAssignments / totalAssignments) * 100) : 0;

    const canSeeRevenue = canViewEventPayments(user, ev, ev.organizingCommittee);

    return {
      eventId: ev.id,
      slug: ev.slug,
      title: ev.title,
      status: ev.status,
      type: ev.type,
      faculty: ev.faculty,
      totalSubmissions: ev.submissions.length,
      submissionsByStatus,
      totalAssignments,
      completedAssignments,
      evaluationProgress,
      totalRegistrations: totalRegs,
      registrationsByCategory,
      paidCount,
      paymentRate,
      checkedInCount,
      estimatedBudget: ev.estimatedBudget,
      allocatedBudget: ev.allocatedBudget,
      revenueCollected: canSeeRevenue ? revenueCollected : null,
    };
  });
}

export async function getFacultyDashboard(facultyId: string) {
  const faculty = await prisma.faculty.findUnique({
    where: { id: facultyId },
    include: {
      departments: { select: { id: true, code: true, name: true } },
      laboratories: { select: { id: true, code: true, name: true } },
      events: {
        orderBy: { startDate: "desc" },
        include: {
          department: { select: { name: true } },
          laboratory: { select: { name: true } },
          _count: { select: { registrations: true, submissions: true } },
        },
      },
    },
  });

  if (!faculty) return null;

  const byStatus: Record<string, number> = {};
  let nationalIntlCount = 0;
  let totalParticipants = 0;
  let totalEstimatedBudget = 0;
  let totalAllocatedBudget = 0;

  for (const ev of faculty.events) {
    byStatus[ev.status] = (byStatus[ev.status] || 0) + 1;
    if (NATIONAL_INTL_TYPES.has(ev.type)) nationalIntlCount++;
    totalParticipants += ev._count.registrations;
    totalEstimatedBudget += ev.estimatedBudget;
    totalAllocatedBudget += ev.allocatedBudget ?? 0;
  }

  return {
    faculty: {
      id: faculty.id,
      code: faculty.code,
      name: faculty.name,
      departmentsCount: faculty.departments.length,
      laboratoriesCount: faculty.laboratories.length,
    },
    eventsCount: faculty.events.length,
    nationalIntlCount,
    byStatus,
    totalParticipants,
    totalEstimatedBudget,
    totalAllocatedBudget,
    events: faculty.events.map((ev) => ({
      id: ev.id,
      slug: ev.slug,
      title: ev.title,
      type: ev.type,
      status: ev.status,
      departmentName: ev.department?.name || null,
      laboratoryName: ev.laboratory?.name || null,
      participantsCount: ev._count.registrations,
      submissionsCount: ev._count.submissions,
      estimatedBudget: ev.estimatedBudget,
      allocatedBudget: ev.allocatedBudget,
    })),
  };
}

export async function getRectorateDashboard() {
  const faculties = await prisma.faculty.findMany({
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true },
  });

  const facultyTables = (
    await Promise.all(faculties.map((f) => getFacultyDashboard(f.id)))
  ).filter((x): x is NonNullable<typeof x> => Boolean(x));

  // Mathematical consistency: Rectorate faculty totals = exact sum of all 8 faculty dashboards
  const totals = facultyTables.reduce(
    (acc, f) => {
      acc.totalEvents += f.eventsCount;
      acc.totalNationalIntl += f.nationalIntlCount;
      acc.totalParticipants += f.totalParticipants;
      acc.totalEstimatedBudget += f.totalEstimatedBudget;
      acc.totalAllocatedBudget += f.totalAllocatedBudget;
      return acc;
    },
    {
      totalEvents: 0,
      totalNationalIntl: 0,
      totalParticipants: 0,
      totalEstimatedBudget: 0,
      totalAllocatedBudget: 0,
    }
  );

  return {
    faculties: facultyTables,
    totals,
  };
}
