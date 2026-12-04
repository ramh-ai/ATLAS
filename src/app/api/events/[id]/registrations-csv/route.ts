import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canReadRegistrations, forbiddenResponse, requireAuth } from "@/lib/rbac";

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
  const regs = await prisma.registration.findMany({
    where: { eventId: id },
    orderBy: { createdAt: "asc" },
  });

  const header = "Nom;Email;Affiliation;Categorie;Tarif_DZD;Statut_Paiement;Reference;Present;Hebergement";
  const rows = regs.map((r) =>
    [
      r.fullName,
      r.email,
      r.affiliation,
      r.category,
      r.feeAmount,
      r.paymentStatus,
      r.transactionRef || "",
      r.checkedInAt ? "OUI" : "NON",
      r.accommodationRequested ? "OUI" : "NON",
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(";")
  );

  const csv = "\uFEFF" + [header, ...rows].join("\r\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="inscriptions-${id}.csv"`,
    },
  });
}
