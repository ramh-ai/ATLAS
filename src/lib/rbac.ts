import { NextResponse } from "next/server";
import type { Event, GlobalRole, OrganizingCommitteeMember, User, ValidationLevel } from "@prisma/client";
import { getSessionUser } from "./auth";
import { prisma } from "./prisma";

/**
 * RBAC Matrix (PUI-R6):
 * - Création/gestion événements : A1 ✗, A2 ✓ (les siens), A3 ◎, N1 ✓, N2 ✓, N3 ✓, N4 ✓
 * - Validation                  : A1/A2/A3 ✗ ; N1/N2/N3/N4 ✓
 * - Soumissions/évaluations     : A1 ◎, A2 ✓, A3 ✗, N1 ◎, N2 ◎, N3 ◎, N4 ✓
 * - Programme                   : A1 ◎, A2 ✓ (les siens), A3 ◎, N1 ✓, N2 ◎, N3 ◎, N4 ✓
 * - Inscriptions/paiements      : A1 ✓, A2 ✓, A3 ✓, N1 ◎, N2 ◎, N3 ◎, N4 ◎
 * - Éditions                    : A1 ◎, A2 ✓, A3 ◎, N1 ✓, N2 ✓, N3 ✓, N4 ✓
 * - Tableaux de bord            : A1 ✗, A2 ◎ (son événement), A3 ✗, N1 ✓, N2 ✓, N3 ✓, N4 ✓
 */

export const ROLE_LABELS_FR: Record<GlobalRole, string> = {
  A1: "Participant / Étudiant (A1)",
  A2: "Enseignant / Organisateur (A2)",
  A3: "Personnel ATS (A3)",
  N1: "Chef de département (N1)",
  N2: "Doyen de faculté (N2)",
  N3: "Rectorat (N3)",
  N4: "Directeur de laboratoire (N4)",
  EXTERNAL: "Externe (Comité / Auteur)",
};

export function canCreateEvent(role: GlobalRole): boolean {
  return role === "A2" || role === "N1" || role === "N2" || role === "N3" || role === "N4";
}

export function canReadEventsAdmin(role: GlobalRole): boolean {
  return role === "A2" || role === "A3" || role === "N1" || role === "N2" || role === "N3" || role === "N4";
}

export function canManageEvent(
  user: Pick<User, "id" | "globalRole"> & Partial<Pick<User, "facultyId" | "departmentId" | "laboratoryId">>,
  event: Pick<Event, "organizerId"> & Partial<Pick<Event, "facultyId" | "departmentId" | "laboratoryId">>
): boolean {
  if (user.globalRole === "N3") return true;
  if (user.globalRole === "N2") {
    if (user.facultyId && event.facultyId) return user.facultyId === event.facultyId;
    return true;
  }
  if (event.organizerId === user.id) {
    return user.globalRole === "A2" || user.globalRole === "N1" || user.globalRole === "N4";
  }
  if (user.globalRole === "N1" && user.departmentId && event.departmentId === user.departmentId) {
    return true;
  }
  if (user.globalRole === "N4" && user.laboratoryId && event.laboratoryId === user.laboratoryId) {
    return true;
  }
  return false;
}

export function canManageProgramme(
  user: Pick<User, "id" | "globalRole"> & Partial<Pick<User, "facultyId" | "departmentId" | "laboratoryId">>,
  event: Pick<Event, "organizerId"> & Partial<Pick<Event, "facultyId" | "departmentId" | "laboratoryId">>
): boolean {
  if (event.organizerId === user.id && ["A2", "N1", "N4", "N2", "N3"].includes(user.globalRole)) {
    return true;
  }
  if (user.globalRole === "N1" && (!user.departmentId || !event.departmentId || user.departmentId === event.departmentId)) {
    return true;
  }
  if (user.globalRole === "N4" && (!user.laboratoryId || !event.laboratoryId || user.laboratoryId === event.laboratoryId)) {
    return true;
  }
  if (user.globalRole === "N3") return true;
  return false;
}

export function canValidateEvent(role: GlobalRole, level: ValidationLevel): boolean {
  if (level === "N1_N4") return role === "N1" || role === "N4";
  if (level === "N2") return role === "N2";
  if (level === "N3") return role === "N3";
  return false;
}

export function canValidateEventForUser(
  user: Pick<User, "id" | "globalRole"> & Partial<Pick<User, "facultyId" | "departmentId" | "laboratoryId">>,
  event: Partial<Pick<Event, "facultyId" | "departmentId" | "laboratoryId">>,
  level: ValidationLevel
): boolean {
  if (!canValidateEvent(user.globalRole, level)) return false;
  if (level === "N2" && user.facultyId && event.facultyId) {
    return user.facultyId === event.facultyId;
  }
  return true;
}

export function canSubmitOrReview(role: GlobalRole): boolean {
  return role !== "A3";
}

export function canManageRegistrations(role: GlobalRole): boolean {
  return role === "A1" || role === "A2" || role === "A3";
}

export function canReadRegistrations(role: GlobalRole): boolean {
  return (
    role === "A1" ||
    role === "A2" ||
    role === "A3" ||
    role === "N1" ||
    role === "N2" ||
    role === "N3" ||
    role === "N4"
  );
}

/**
 * Only the event organizer and the organizing committee TREASURER see detailed payments.
 */
export function canViewEventPayments(
  user: Pick<User, "id" | "globalRole">,
  event: Pick<Event, "organizerId">,
  organizingMembers: Array<Pick<OrganizingCommitteeMember, "userId" | "role">> = []
): boolean {
  if (event.organizerId === user.id) return true;
  return organizingMembers.some((m) => m.userId === user.id && m.role === "TREASURER");
}

export function canScanBadges(role: GlobalRole): boolean {
  return role === "A3" || role === "A2" || role === "N4";
}

export async function canScanBadgesForEvent(
  user: Pick<User, "id" | "globalRole">,
  eventId?: string
): Promise<boolean> {
  if (canScanBadges(user.globalRole)) return true;
  if (eventId) {
    const volunteer = await prisma.organizingCommitteeMember.findFirst({
      where: { eventId, userId: user.id, role: "VOLUNTEER" },
    });
    if (volunteer) return true;
  } else {
    const anyVolunteer = await prisma.organizingCommitteeMember.findFirst({
      where: { userId: user.id, role: "VOLUNTEER" },
    });
    if (anyVolunteer) return true;
  }
  return false;
}

export function canViewDashboard(role: GlobalRole): boolean {
  return role === "A2" || role === "N1" || role === "N2" || role === "N3" || role === "N4";
}

export function canExportEditions(
  user: Pick<User, "id" | "globalRole">,
  event: Pick<Event, "organizerId">
): boolean {
  if (["N1", "N2", "N3", "N4"].includes(user.globalRole)) return true;
  if (user.globalRole === "A2" && event.organizerId === user.id) return true;
  return false;
}

export async function getEventCommitteeMember(userId: string, eventId: string) {
  return prisma.committeeMember.findFirst({
    where: { eventId, userId },
  });
}

export async function getEventOrganizingMember(userId: string, eventId: string) {
  return prisma.organizingCommitteeMember.findFirst({
    where: { eventId, userId },
  });
}

export async function requireAuth(): Promise<
  { user: User; error: null } | { user: null; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Authentification requise." },
        { status: 401 }
      ),
    };
  }
  return { user, error: null };
}

export function forbiddenResponse(message = "Accès refusé par la matrice RBAC.") {
  return NextResponse.json({ error: message }, { status: 403 });
}
