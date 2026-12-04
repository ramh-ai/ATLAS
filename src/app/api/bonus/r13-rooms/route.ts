import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const minCapacity = Number(req.nextUrl.searchParams.get("minCapacity") || 0);
  const facultyId = req.nextUrl.searchParams.get("facultyId") || undefined;
  const startDateStr = req.nextUrl.searchParams.get("startDate");
  const endDateStr = req.nextUrl.searchParams.get("endDate");
  const excludeEventId = req.nextUrl.searchParams.get("excludeEventId") || undefined;

  const dbRooms = await prisma.room.findMany({
    where: {
      capacity: { gte: minCapacity },
      ...(facultyId ? { OR: [{ facultyId }, { facultyId: null }] } : {}),
    },
    orderBy: [{ isR13: "desc" }, { capacity: "desc" }],
    include: {
      faculty: { select: { code: true, name: true } },
    },
  });

  let occupiedCodes = new Set<string>();
  if (startDateStr && endDateStr) {
    const start = new Date(startDateStr);
    const end = new Date(endDateStr);
    const busyEvents = await prisma.event.findMany({
      where: {
        id: excludeEventId ? { not: excludeEventId } : undefined,
        roomCode: { not: null },
        status: { notIn: ["N1_REFUSED", "N2_REFUSED", "N3_REFUSED", "CLOSED"] },
        startDate: { lte: end },
        endDate: { gte: start },
      },
      select: { roomCode: true },
    });
    occupiedCodes = new Set(busyEvents.map((e) => e.roomCode!).filter(Boolean));
  }

  const rooms = dbRooms.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    capacity: r.capacity,
    equipment: r.equipment,
    location: r.location,
    isR13: r.isR13,
    faculty: r.faculty,
    available: !occupiedCodes.has(r.code),
    source: r.isR13 ? "R13-CAMPUS-API-MOCK" : "ENTITE-UNIVERSITAIRE",
  }));

  return NextResponse.json({ rooms, checkedAt: new Date().toISOString() });
}
