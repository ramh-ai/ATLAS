import { NextResponse } from "next/server";
import type { Event, GlobalRole, User } from "@prisma/client";
import { getSessionUser } from "./auth";
import { prisma } from "./prisma";

/**
 * RBAC Matrix (from specification):
 * Event creation/management:
 *   A1: none
 *   A2: full (organizer)
 *   A3: read
 *   N1: read
 *   N2: full (first validation + management)
 *   N3: full (final validation + management)
 *   N4: full (lab director, same rights as organizer)
 * Registrations/payments:
 *   A1, A2, A3: full
 *   N1, N2, N3, N4: read
 */

export const ROLE_LABELS_FR: Record<GlobalRole, string> = {
  A1: "Participant / Étudiant (A1)",
  A2: "Organisateur / Enseignant (A2)",
  A3: "Personnel ATS (A3)",
  N1: "Chef de département (N1)",
  N2: "Doyen de faculté (N2)",
  N3: "Rectorat (N3)",
  N4: "Directeur de laboratoire (N4)",
  EXTERNAL: "Externe (Comité / Auteur)",
};

export function canCreateEvent(role: GlobalRole): boolean {
  return role === "A2" || role === "N4" || role === "N2" || role === "N3";
}

export function canReadEventsAdmin(role: GlobalRole): boolean {
  return role === "A2" || role === "A3" || role === "N1" || role === "N2" || role === "N3" || role === "N4";
}

export function canManageEvent(user: Pick<User, "id" | "globalRole">, event: Pick<Event, "organizerId">): boolean {
  if (user.globalRole === "N2" || user.globalRole === "N3") return true;
  if ((user.globalRole === "A2" || user.globalRole === "N4") && event.organizerId === user.id) return true;
  return false;
}

export function canValidateEvent(role: GlobalRole, level: "N2" | "N3"): boolean {
  if (level === "N2") return role === "N2";
  if (level === "N3") return role === "N3";
  return false;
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

export function canScanBadges(role: GlobalRole): boolean {
  return role === "A3" || role === "A2" || role === "N4";
}

export async function getEventCommitteeMember(userId: string, eventId: string) {
  return prisma.committeeMember.findFirst({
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
