import type {
  EventFormat,
  EventType,
  OrganizingEntityType,
  ValidationLevel,
} from "@prisma/client";
import { prisma } from "./prisma";
import { getSystemSettings } from "./settings";

export type EventScope = "INTERNATIONAL" | "NATIONAL" | "LOCAL";

export const EVENT_TYPE_META: Record<
  EventType,
  { labelFr: string; labelEn: string; scope: EventScope; circuitScope: "FULL" | "LOCAL" }
> = {
  INTERNATIONAL_CONF: {
    labelFr: "Conférence internationale",
    labelEn: "International Conference",
    scope: "INTERNATIONAL",
    circuitScope: "FULL",
  },
  INTERNATIONAL_COLLOQUIUM: {
    labelFr: "Colloque international",
    labelEn: "International Colloquium",
    scope: "INTERNATIONAL",
    circuitScope: "FULL",
  },
  NATIONAL_CONF: {
    labelFr: "Conférence nationale",
    labelEn: "National Conference",
    scope: "NATIONAL",
    circuitScope: "FULL",
  },
  NATIONAL_COLLOQUIUM: {
    labelFr: "Colloque national",
    labelEn: "National Colloquium",
    scope: "NATIONAL",
    circuitScope: "FULL",
  },
  THEMATIC_SCHOOL: {
    labelFr: "École thématique / d'été",
    labelEn: "Thematic / Summer School",
    scope: "NATIONAL",
    circuitScope: "FULL",
  },
  STUDY_DAY: {
    labelFr: "Journée d'étude",
    labelEn: "Study Day",
    scope: "LOCAL",
    circuitScope: "LOCAL",
  },
  SEMINAR: {
    labelFr: "Séminaire",
    labelEn: "Seminar",
    scope: "LOCAL",
    circuitScope: "LOCAL",
  },
  WORKSHOP: {
    labelFr: "Workshop / Atelier",
    labelEn: "Workshop",
    scope: "LOCAL",
    circuitScope: "LOCAL",
  },
  DOCTORAL_DAY: {
    labelFr: "Journée doctorale",
    labelEn: "Doctoral Day",
    scope: "LOCAL",
    circuitScope: "LOCAL",
  },
  ROUND_TABLE: {
    labelFr: "Table ronde / Conférence-débat",
    labelEn: "Round Table / Debate",
    scope: "LOCAL",
    circuitScope: "LOCAL",
  },
};

export const ORGANIZING_ENTITY_LABELS: Record<OrganizingEntityType, string> = {
  LAB: "Laboratoire de recherche",
  DEPARTMENT: "Département",
  FACULTY: "Faculté",
  RECTORATE: "Rectorat",
};

export const EVENT_FORMAT_LABELS: Record<EventFormat, string> = {
  IN_PERSON: "Présentiel",
  HYBRID: "Hybride",
  ONLINE: "En ligne",
};

export function getEventScope(type: EventType): EventScope {
  return EVENT_TYPE_META[type].scope;
}

/**
 * RG-02: Computes the ordered validation chain based on event scope and organizing entity.
 * - INTERNATIONAL / NATIONAL / THEMATIC_SCHOOL: N1_N4 -> N2 -> N3
 * - LOCAL: N1_N4 -> N2
 * - If organizingEntityType === "FACULTY": starts at N2
 * - If organizingEntityType === "RECTORATE": only N3
 */
export function getValidationChain(
  type: EventType,
  organizingEntityType: OrganizingEntityType
): ValidationLevel[] {
  if (organizingEntityType === "RECTORATE") {
    return ["N3"];
  }

  const isFull = EVENT_TYPE_META[type].circuitScope === "FULL";
  if (organizingEntityType === "FACULTY") {
    return isFull ? ["N2", "N3"] : ["N2"];
  }

  return isFull ? ["N1_N4", "N2", "N3"] : ["N1_N4", "N2"];
}

export function getNextValidationLevel(
  type: EventType,
  organizingEntityType: OrganizingEntityType,
  currentLevel: ValidationLevel | null
): ValidationLevel | null {
  const chain = getValidationChain(type, organizingEntityType);
  if (!currentLevel) return chain[0] ?? null;
  const idx = chain.indexOf(currentLevel);
  if (idx === -1 || idx + 1 >= chain.length) return null;
  return chain[idx + 1];
}

export function isFinalValidationLevel(
  type: EventType,
  organizingEntityType: OrganizingEntityType,
  level: ValidationLevel
): boolean {
  const chain = getValidationChain(type, organizingEntityType);
  return chain[chain.length - 1] === level;
}

/**
 * RG-14: Minimum submission notice period (90d international, 60d national/school, 30d local).
 */
export function getRequiredNoticeDays(
  type: EventType,
  settings: {
    delayInternationalDays: number;
    delayNationalDays: number;
    delayLocalDays: number;
  }
): number {
  const scope = getEventScope(type);
  if (scope === "INTERNATIONAL") return settings.delayInternationalDays;
  if (scope === "NATIONAL") return settings.delayNationalDays;
  return settings.delayLocalDays;
}

export function checkSubmissionNoticePeriod(params: {
  type: EventType;
  startDate: Date;
  referenceDate?: Date;
  settings: {
    delayInternationalDays: number;
    delayNationalDays: number;
    delayLocalDays: number;
  };
}) {
  const ref = params.referenceDate ?? new Date();
  const refDay = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());
  const startDay = Date.UTC(
    params.startDate.getUTCFullYear(),
    params.startDate.getUTCMonth(),
    params.startDate.getUTCDate()
  );
  const actualDays = Math.floor((startDay - refDay) / (1000 * 60 * 60 * 24));
  const requiredDays = getRequiredNoticeDays(params.type, params.settings);
  const ok = actualDays >= requiredDays;

  return {
    ok,
    actualDays,
    requiredDays,
    scope: getEventScope(params.type),
    message: ok
      ? null
      : `RG-14 : Délai de dépôt insuffisant pour une manifestation de portée ${
          getEventScope(params.type) === "INTERNATIONAL"
            ? "internationale"
            : getEventScope(params.type) === "NATIONAL"
              ? "nationale"
              : "locale"
        }. Délai minimal requis : ${requiredDays} jours (délai actuel : ${actualDays} jours).`,
  };
}

export async function checkEventWarningsAndConflicts(params: {
  eventId?: string;
  type: EventType;
  facultyId?: string | null;
  roomCode?: string | null;
  startDate: Date;
  endDate: Date;
}) {
  const settings = await getSystemSettings();
  const notice = checkSubmissionNoticePeriod({
    type: params.type,
    startDate: params.startDate,
    settings,
  });

  // RG-03: University calendar conflicts (holidays, vacations, exams)
  const calendarHits = await prisma.universityCalendarEntry.findMany({
    where: {
      startDate: { lte: params.endDate },
      endDate: { gte: params.startDate },
    },
    orderBy: { startDate: "asc" },
  });

  const calendarWarnings = calendarHits.map((c) => ({
    id: c.id,
    title: c.title,
    type: c.type,
    startDate: c.startDate.toISOString(),
    endDate: c.endDate.toISOString(),
    message: `RG-03 : Chevauchement avec le calendrier universitaire (${c.title}, ${c.startDate.toLocaleDateString("fr-FR")} - ${c.endDate.toLocaleDateString("fr-FR")}).`,
  }));

  // RG-15: Same faculty overlap for national/international events
  const scope = getEventScope(params.type);
  let overlapWarnings: Array<{
    eventId: string;
    title: string;
    type: string;
    startDate: string;
    endDate: string;
    message: string;
  }> = [];

  if ((scope === "NATIONAL" || scope === "INTERNATIONAL") && params.facultyId) {
    const overlappingEvents = await prisma.event.findMany({
      where: {
        id: params.eventId ? { not: params.eventId } : undefined,
        facultyId: params.facultyId,
        type: {
          in: [
            "INTERNATIONAL_CONF",
            "INTERNATIONAL_COLLOQUIUM",
            "NATIONAL_CONF",
            "NATIONAL_COLLOQUIUM",
            "THEMATIC_SCHOOL",
          ],
        },
        status: { notIn: ["N1_REFUSED", "N2_REFUSED", "N3_REFUSED", "CLOSED"] },
        startDate: { lte: params.endDate },
        endDate: { gte: params.startDate },
      },
      select: { id: true, title: true, type: true, startDate: true, endDate: true },
    });

    overlapWarnings = overlappingEvents.map((ev) => ({
      eventId: ev.id,
      title: ev.title,
      type: ev.type,
      startDate: ev.startDate.toISOString(),
      endDate: ev.endDate.toISOString(),
      message: `RG-15 : Une autre manifestation nationale/internationale de la même faculté ("${ev.title}") a lieu aux mêmes dates.`,
    }));
  }

  // RG-04: Room conflict check
  let roomConflict: { eventId: string; title: string; roomCode: string } | null = null;
  if (params.roomCode && params.roomCode.trim()) {
    const conflictingRoomEvent = await prisma.event.findFirst({
      where: {
        id: params.eventId ? { not: params.eventId } : undefined,
        roomCode: params.roomCode.trim(),
        status: { notIn: ["N1_REFUSED", "N2_REFUSED", "N3_REFUSED", "CLOSED"] },
        startDate: { lte: params.endDate },
        endDate: { gte: params.startDate },
      },
      select: { id: true, title: true, roomCode: true },
    });
    if (conflictingRoomEvent && conflictingRoomEvent.roomCode) {
      roomConflict = {
        eventId: conflictingRoomEvent.id,
        title: conflictingRoomEvent.title,
        roomCode: conflictingRoomEvent.roomCode,
      };
    }
  }

  return {
    notice,
    calendarWarnings,
    overlapWarnings,
    roomConflict,
  };
}
