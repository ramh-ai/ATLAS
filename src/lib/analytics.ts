import type { User } from "@prisma/client";
import { prisma } from "./prisma";
import { canManageEvent } from "./rbac";

export interface AnalyticsFilters {
  year?: string;
  month?: string;
  eventId?: string;
  facultyId?: string;
  departmentId?: string;
  laboratoryId?: string;
  type?: string;
  format?: string;
  search?: string;
  from?: string;
  to?: string;
}

function pct(value: number, base: number) {
  return base > 0 ? Math.round((value / base) * 1000) / 10 : 0;
}

export async function getAnalyticsData(
  user: User,
  filters: AnalyticsFilters
) {
  const events = await prisma.event.findMany({
    orderBy: { startDate: "asc" },
    include: {
      faculty: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      laboratory: { select: { id: true, code: true, name: true } },
      organizingCommittee: { select: { userId: true, role: true } },
      registrations: {
        select: {
          id: true,
          category: true,
          attendanceMode: true,
          paymentStatus: true,
          feeAmount: true,
          paidAt: true,
          checkedInAt: true,
          onlineCheckedInAt: true,
          createdAt: true,
          transactions: {
            where: { status: "SUCCEEDED" },
            select: { amount: true, updatedAt: true },
          },
        },
      },
      expenses: {
        orderBy: { expenseDate: "asc" },
        select: {
          id: true,
          category: true,
          description: true,
          estimatedAmount: true,
          actualAmount: true,
          expenseDate: true,
          supportingDocument: true,
        },
      },
    },
  });

  const treasuryEventIds = new Set(
    events
      .filter((event) =>
        event.organizingCommittee.some(
          (member) => member.userId === user.id && member.role === "TREASURER"
        )
      )
      .map((event) => event.id)
  );

  let scoped = events.filter(
    (event) =>
      canManageEvent(user, event) ||
      user.globalRole === "N3" ||
      treasuryEventIds.has(event.id)
  );

  if (filters.eventId) scoped = scoped.filter((event) => event.id === filters.eventId);
  if (filters.facultyId) scoped = scoped.filter((event) => event.facultyId === filters.facultyId);
  if (filters.departmentId) scoped = scoped.filter((event) => event.departmentId === filters.departmentId);
  if (filters.laboratoryId) scoped = scoped.filter((event) => event.laboratoryId === filters.laboratoryId);
  if (filters.type) scoped = scoped.filter((event) => event.type === filters.type);
  if (filters.format) scoped = scoped.filter((event) => event.format === filters.format);
  if (filters.search) {
    const needle = filters.search.toLocaleLowerCase();
    scoped = scoped.filter((event) => event.title.toLocaleLowerCase().includes(needle));
  }
  if (filters.year) {
    const year = Number(filters.year);
    scoped = scoped.filter((event) => event.startDate.getFullYear() === year);
  }
  if (filters.month) {
    const month = Number(filters.month);
    scoped = scoped.filter((event) => event.startDate.getMonth() + 1 === month);
  }
  if (filters.from) {
    const fromDate = new Date(filters.from);
    scoped = scoped.filter((event) => event.startDate >= fromDate);
  }
  if (filters.to) {
    const toDate = new Date(filters.to);
    scoped = scoped.filter((event) => event.startDate <= toDate);
  }

  const financialEvents = scoped.map((event) => {
    const expenseRows = event.expenses;
    const recordedExpenses = expenseRows.filter((expense) => expense.actualAmount !== null);
    const actualExpenditure = recordedExpenses.reduce(
      (sum, expense) => sum + (expense.actualAmount ?? 0),
      0
    );
    const estimatedExpense = expenseRows.reduce(
      (sum, expense) => sum + expense.estimatedAmount,
      0
    );
    const paidRevenue = event.registrations.reduce((sum, registration) => {
      const succeeded = registration.transactions.reduce(
        (transactionSum, transaction) => transactionSum + transaction.amount,
        0
      );
      if (succeeded > 0) return sum + succeeded;
      if (registration.paymentStatus === "PAID") return sum + registration.feeAmount;
      return sum;
    }, 0);
    const remaining = event.estimatedBudget - actualExpenditure;
    return {
      id: event.id,
      slug: event.slug,
      title: event.title,
      type: event.type,
      format: event.format,
      date: event.startDate.toISOString(),
      faculty: event.faculty,
      department: event.department,
      laboratory: event.laboratory,
      estimatedBudget: event.estimatedBudget,
      actualExpenditure: recordedExpenses.length > 0 ? actualExpenditure : null,
      recordedExpenseCount: recordedExpenses.length,
      remaining: recordedExpenses.length > 0 ? remaining : null,
      variance: recordedExpenses.length > 0 ? actualExpenditure - event.estimatedBudget : null,
      executionRate: recordedExpenses.length > 0 ? pct(actualExpenditure, event.estimatedBudget) : null,
      estimatedExpenses: estimatedExpense,
      revenue: paidRevenue,
      expenses: expenseRows.map((expense) => ({
        ...expense,
        expenseDate: expense.expenseDate.toISOString(),
        difference:
          expense.actualAmount === null
            ? null
            : expense.actualAmount - expense.estimatedAmount,
        executionRate:
          expense.actualAmount === null
            ? null
            : pct(expense.actualAmount, expense.estimatedAmount),
      })),
      registrations: event.registrations.length,
    };
  });

  const attendanceEvents = scoped.map((event) => {
    const registrations = event.registrations;
    const confirmed = registrations.filter((registration) => registration.paymentStatus === "PAID");
    const attended = confirmed.filter(
      (registration) => registration.checkedInAt !== null || registration.onlineCheckedInAt !== null
    );
    const categoryStats: Record<string, { registered: number; attended: number }> = {};
    const modeStats: Record<string, { registered: number; attended: number }> = {};
    for (const registration of registrations) {
      const category = registration.category;
      categoryStats[category] ??= { registered: 0, attended: 0 };
      categoryStats[category].registered++;
      if (
        registration.paymentStatus === "PAID" &&
        (registration.checkedInAt !== null || registration.onlineCheckedInAt !== null)
      ) {
        categoryStats[category].attended++;
      }
      const mode = registration.attendanceMode;
      modeStats[mode] ??= { registered: 0, attended: 0 };
      modeStats[mode].registered++;
      if (
        registration.paymentStatus === "PAID" &&
        (registration.checkedInAt !== null || registration.onlineCheckedInAt !== null)
      ) {
        modeStats[mode].attended++;
      }
    }
    return {
      id: event.id,
      slug: event.slug,
      title: event.title,
      type: event.type,
      format: event.format,
      date: event.startDate.toISOString(),
      faculty: event.faculty,
      department: event.department,
      laboratory: event.laboratory,
      registered: registrations.length,
      confirmed: confirmed.length,
      paid: confirmed.length,
      attended: attended.length,
      absent: Math.max(confirmed.length - attended.length, 0),
      attendanceRate: pct(attended.length, confirmed.length),
      fulfillmentRate: pct(confirmed.length, registrations.length),
      categories: Object.entries(categoryStats).map(([category, values]) => ({
        category,
        ...values,
      })),
      modes: Object.entries(modeStats).map(([mode, values]) => ({ mode, ...values })),
    };
  });

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const months = Array.from({ length: 12 }, (_, index) => {
    const monthEvents = scoped.filter((event) => event.startDate.getMonth() === index);
    const monthAttendance = attendanceEvents.filter((event) => new Date(event.date).getMonth() === index);
    const estimated = monthEvents.reduce((sum, event) => sum + event.estimatedBudget, 0);
    const recordedExpenses = monthEvents.flatMap((event) => event.expenses.filter((expense) => expense.actualAmount !== null));
    const actual = recordedExpenses.reduce((sum, expense) => sum + (expense.actualAmount ?? 0), 0);
    const revenue = monthEvents.reduce((sum, event) => {
      return sum + event.registrations.reduce((eventSum, registration) => {
        const succeeded = registration.transactions.reduce((s, transaction) => s + transaction.amount, 0);
        return eventSum + (succeeded > 0 ? succeeded : registration.paymentStatus === "PAID" ? registration.feeAmount : 0);
      }, 0);
    }, 0);
    const registered = monthAttendance.reduce((sum, event) => sum + event.registered, 0);
    const attended = monthAttendance.reduce((sum, event) => sum + event.attended, 0);
    return {
      month: monthNames[index],
      monthNumber: index + 1,
      estimated,
      actual,
      revenue,
      variance: actual - estimated,
      executionRate: pct(actual, estimated),
      registered,
      attended,
      attendanceRate: pct(attended, monthAttendance.reduce((sum, event) => sum + event.confirmed, 0)),
      absent: monthAttendance.reduce((sum, event) => sum + event.absent, 0),
    };
  });

  const categoryTotals: Record<string, number> = {};
  for (const event of financialEvents) {
    for (const expense of event.expenses) {
      if (expense.actualAmount !== null) {
        categoryTotals[expense.category] =
          (categoryTotals[expense.category] ?? 0) + expense.actualAmount;
      }
    }
  }

  const facultyTotals = new Map<string, { name: string; estimated: number; actual: number; revenue: number; registered: number; attended: number }>();
  for (const event of scoped) {
    if (!event.faculty) continue;
    const current = facultyTotals.get(event.faculty.id) ?? {
      name: event.faculty.name,
      estimated: 0,
      actual: 0,
      revenue: 0,
      registered: 0,
      attended: 0,
    };
    current.estimated += event.estimatedBudget;
    current.actual += event.expenses
      .filter((expense) => expense.actualAmount !== null)
      .reduce((sum, expense) => sum + (expense.actualAmount ?? 0), 0);
    current.revenue += event.registrations.reduce((sum, registration) => {
      const succeeded = registration.transactions.reduce((s, transaction) => s + transaction.amount, 0);
      return sum + (succeeded > 0 ? succeeded : registration.paymentStatus === "PAID" ? registration.feeAmount : 0);
    }, 0);
    current.registered += event.registrations.length;
    current.attended += event.registrations.filter(
      (registration) =>
        registration.paymentStatus === "PAID" &&
        (registration.checkedInAt !== null || registration.onlineCheckedInAt !== null)
    ).length;
    facultyTotals.set(event.faculty.id, current);
  }

  const financialTotals = {
    estimated: financialEvents.reduce((sum, event) => sum + event.estimatedBudget, 0),
    actual: financialEvents.reduce((sum, event) => sum + (event.actualExpenditure ?? 0), 0),
    revenue: financialEvents.reduce((sum, event) => sum + event.revenue, 0),
  };
  const attendanceTotals = {
    registered: attendanceEvents.reduce((sum, event) => sum + event.registered, 0),
    confirmed: attendanceEvents.reduce((sum, event) => sum + event.confirmed, 0),
    attended: attendanceEvents.reduce((sum, event) => sum + event.attended, 0),
  };

  const [faculties, departments, laboratories] = await Promise.all([
    prisma.faculty.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    prisma.department.findMany({
      where: filters.facultyId ? { facultyId: filters.facultyId } : undefined,
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, facultyId: true },
    }),
    prisma.laboratory.findMany({
      where: filters.facultyId ? { facultyId: filters.facultyId } : undefined,
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, facultyId: true, departmentId: true },
    }),
  ]);

  return {
    financialEvents,
    attendanceEvents,
    months,
    categoryTotals: Object.entries(categoryTotals).map(([category, amount]) => ({ category, amount })),
    facultyTotals: Array.from(facultyTotals, ([id, values]) => ({ id, ...values })),
    financialTotals: {
      ...financialTotals,
      remaining: financialTotals.estimated - financialTotals.actual,
      executionRate: pct(financialTotals.actual, financialTotals.estimated),
      eventCount: scoped.length,
    },
    attendanceTotals: {
      ...attendanceTotals,
      absent: Math.max(attendanceTotals.confirmed - attendanceTotals.attended, 0),
      attendanceRate: pct(attendanceTotals.attended, attendanceTotals.confirmed),
      averagePerEvent: scoped.length > 0 ? Math.round(attendanceTotals.attended / scoped.length) : 0,
      eventCount: scoped.length,
    },
    filterOptions: { faculties, departments, laboratories },
  };
}
