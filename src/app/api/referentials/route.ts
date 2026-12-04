import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { EVENT_TYPE_META } from "@/lib/event-rules";

export async function GET() {
  const [faculties, rooms, calendarEntries, settings] = await Promise.all([
    prisma.faculty.findMany({
      orderBy: { code: "asc" },
      include: {
        departments: { orderBy: { name: "asc" } },
        laboratories: { orderBy: { name: "asc" } },
      },
    }),
    prisma.room.findMany({
      orderBy: [{ isR13: "desc" }, { name: "asc" }],
      include: {
        faculty: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
      },
    }),
    prisma.universityCalendarEntry.findMany({
      orderBy: { startDate: "asc" },
    }),
    getSystemSettings(),
  ]);

  return NextResponse.json({
    faculties,
    rooms,
    calendarEntries,
    settings,
    eventTypes: Object.entries(EVENT_TYPE_META).map(([code, meta]) => ({
      code,
      ...meta,
    })),
  });
}
