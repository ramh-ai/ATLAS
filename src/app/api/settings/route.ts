import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { forbiddenResponse, requireAuth } from "@/lib/rbac";
import { getSystemSettings } from "@/lib/settings";
import { recordAudit } from "@/lib/audit";

const updateSettingsSchema = z.object({
  delayInternationalDays: z.coerce.number().int().min(1).max(365).optional(),
  delayNationalDays: z.coerce.number().int().min(1).max(365).optional(),
  delayLocalDays: z.coerce.number().int().min(1).max(365).optional(),
  reviewDelayDays: z.coerce.number().int().min(1).max(90).optional(),
  paymentDeadlineDays: z.coerce.number().int().min(1).max(90).optional(),
  paymentReminderDays: z.coerce.number().int().min(1).max(60).optional(),
  maxSubmissionsPerAuthor: z.coerce.number().int().min(1).max(10).optional(),
  maxAbstractWords: z.coerce.number().int().min(50).max(2000).optional(),
  maxPdfSizeMb: z.coerce.number().int().min(1).max(50).optional(),
});

export async function GET() {
  const settings = await getSystemSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (auth.user.globalRole !== "N3") {
    return forbiddenResponse("Seul le Rectorat (N3) peut modifier les paramètres globaux.");
  }

  const body = await req.json();
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Paramètres invalides." },
      { status: 400 }
    );
  }

  const before = await getSystemSettings();
  const updated = await prisma.systemSettings.update({
    where: { id: "default" },
    data: parsed.data,
  });

  await recordAudit({
    actorId: auth.user.id,
    action: "SYSTEM_SETTINGS_UPDATED",
    entityType: "SystemSettings",
    entityId: "default",
    before,
    after: updated,
    reason: "Mise à jour des seuils réglementaires par le Rectorat",
  });

  return NextResponse.json({ settings: updated });
}
