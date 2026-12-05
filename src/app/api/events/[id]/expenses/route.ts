import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth, canManageEvent, forbiddenResponse } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";

const expenseSchema = z.object({
  category: z.enum([
    "TRANSPORTATION",
    "ACCOMMODATION",
    "CATERING",
    "MATERIALS",
    "PRINTING",
    "EQUIPMENT",
    "GUEST_SPEAKERS",
    "OTHER",
  ]),
  description: z.string().trim().min(1).max(2000),
  estimatedAmount: z.number().finite().min(0),
  actualAmount: z.number().finite().min(0).nullable().optional(),
  expenseDate: z.string().datetime(),
  supportingDocument: z.string().trim().max(255).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await prisma.event.findUnique({
    where: { id },
    include: { organizingCommittee: { select: { userId: true, role: true } } },
  });
  if (!event) return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });

  const isTreasurer = event.organizingCommittee.some(
    (member) => member.userId === auth.user.id && member.role === "TREASURER"
  );
  if (!canManageEvent(auth.user, event) && !isTreasurer && auth.user.globalRole !== "N3") {
    return forbiddenResponse("Vous ne pouvez pas enregistrer des dépenses pour cette manifestation.");
  }

  const parsed = expenseSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Données invalides." }, { status: 400 });
  }

  const expense = await prisma.eventExpense.create({
    data: {
      eventId: event.id,
      category: parsed.data.category,
      description: parsed.data.description,
      estimatedAmount: parsed.data.estimatedAmount,
      actualAmount: parsed.data.actualAmount ?? null,
      expenseDate: new Date(parsed.data.expenseDate),
      supportingDocument: parsed.data.supportingDocument || null,
      recordedById: auth.user.id,
    },
  });

  await recordAudit({
    actorId: auth.user.id,
    action: "EVENT_EXPENSE_RECORDED",
    entityType: "EventExpense",
    entityId: expense.id,
    metadata: { eventId: event.id, category: expense.category, actualAmount: expense.actualAmount },
  });

  return NextResponse.json({ expense }, { status: 201 });
}
