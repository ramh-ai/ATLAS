import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canViewDashboard, forbiddenResponse, requireAuth } from "@/lib/rbac";
import {
  getFacultyDashboard,
  getOrganizerEventMetrics,
  getRectorateDashboard,
} from "@/lib/dashboards";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (!canViewDashboard(auth.user.globalRole)) {
    return forbiddenResponse("Accès aux tableaux de bord réservé aux profils A2, N1, N2, N3 et N4.");
  }

  const scope = req.nextUrl.searchParams.get("scope");
  const eventId = req.nextUrl.searchParams.get("eventId") || undefined;

  if (scope === "rectorate" || auth.user.globalRole === "N3") {
    if (auth.user.globalRole !== "N3") {
      return forbiddenResponse("Tableau de bord Rectorat réservé au profil N3.");
    }
    const [rectorate, organizerMetrics] = await Promise.all([
      getRectorateDashboard(),
      getOrganizerEventMetrics(auth.user, eventId),
    ]);
    return NextResponse.json({ role: auth.user.globalRole, rectorate, organizerMetrics });
  }

  if (scope === "faculty" || auth.user.globalRole === "N2") {
    if (auth.user.globalRole !== "N2") {
      return forbiddenResponse("Tableau de bord Faculté réservé au Doyen (N2).");
    }
    let targetFacultyId = auth.user.facultyId;
    if (!targetFacultyId) {
      const firstFac = await prisma.faculty.findFirst({ orderBy: { code: "asc" } });
      targetFacultyId = firstFac?.id ?? null;
    }
    const [facultyDashboard, organizerMetrics] = await Promise.all([
      targetFacultyId ? getFacultyDashboard(targetFacultyId) : null,
      getOrganizerEventMetrics(auth.user, eventId),
    ]);
    return NextResponse.json({ role: auth.user.globalRole, facultyDashboard, organizerMetrics });
  }

  const organizerMetrics = await getOrganizerEventMetrics(auth.user, eventId);
  return NextResponse.json({ role: auth.user.globalRole, organizerMetrics });
}
