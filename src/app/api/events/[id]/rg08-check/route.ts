import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canManageProgramme, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { processRg08Event } from "@/lib/rg08";

const rg08Schema = z.object({
  mode: z.enum(["remind", "withdraw", "auto"]).default("auto"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  }
  if (!canManageProgramme(auth.user, event)) return forbiddenResponse();

  const body = await req.json().catch(() => null);
  const parsed = rg08Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Mode RG-08 invalide." }, { status: 400 });
  }

  try {
    const result = await processRg08Event({
      eventId: event.id,
      mode: parsed.data.mode,
      actorId: auth.user.id,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[rg08-check] Could not process event:", error);
    return NextResponse.json(
      { error: "Le traitement RG-08 a échoué. Réessayez ou contactez l'administrateur." },
      { status: 500 }
    );
  }
}
