import { NextRequest, NextResponse } from "next/server";
import { requireAuth, canViewDashboard, forbiddenResponse } from "@/lib/rbac";
import { getAnalyticsData } from "@/lib/analytics";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  if (!canViewDashboard(auth.user.globalRole) && auth.user.globalRole !== "A2") {
    return forbiddenResponse("Accès aux statistiques réservé aux profils autorisés.");
  }

  const params = req.nextUrl.searchParams;
  const data = await getAnalyticsData(auth.user, {
    year: params.get("year") || undefined,
    month: params.get("month") || undefined,
    eventId: params.get("eventId") || undefined,
    facultyId: params.get("facultyId") || undefined,
    departmentId: params.get("departmentId") || undefined,
    laboratoryId: params.get("laboratoryId") || undefined,
    type: params.get("type") || undefined,
    format: params.get("format") || undefined,
    search: params.get("search") || undefined,
    from: params.get("from") || undefined,
    to: params.get("to") || undefined,
  });

  return NextResponse.json({
    role: auth.user.globalRole,
    ...data,
  });
}
