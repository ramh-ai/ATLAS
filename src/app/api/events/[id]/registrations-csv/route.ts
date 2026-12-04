import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canReadRegistrations, canViewEventPayments, forbiddenResponse, requireAuth } from "@/lib/rbac";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (!canReadRegistrations(auth.user.globalRole) || auth.user.globalRole === "A1") {
    return forbiddenResponse();
  }

  const { id } = await context.params;
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      organizingCommittee: { select: { userId: true, role: true } },
      registrations: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }

  const canSeePayments = canViewEventPayments(auth.user, event, event.organizingCommittee);
  const header = canSeePayments
    ? "Nom;Email;Affiliation;Categorie;Mode;Tarif_DZD;Statut_Paiement;Reference;Present;Hebergement"
    : "Nom;Email;Affiliation;Categorie;Mode;Present;Hebergement";

  const rows = event.registrations.map((r) => {
    const base = [r.fullName, r.email, r.affiliation, r.category, r.attendanceMode];
    const pay = canSeePayments ? [r.feeAmount, r.paymentStatus, r.transactionRef || ""] : [];
    const tail = [r.checkedInAt ? "OUI" : "NON", r.accommodationRequested ? "OUI" : "NON"];
    return [...base, ...pay, ...tail]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(";");
  });

  const csv = "\uFEFF" + [header, ...rows].join("\r\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="inscriptions-${id}.csv"`,
    },
  });
}
