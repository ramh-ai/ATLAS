import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

const interestSchema = z.object({
  topic: z.string().trim().min(2).max(191),
  domain: z.string().trim().max(191).optional(),
  alertsEnabled: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const parsed = interestSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Centre d'intérêt invalide." }, { status: 400 });

  const interest = await prisma.$transaction(async (transaction) => {
    const savedInterest = await transaction.userInterest.upsert({
      where: { userId_topic: { userId: user.id, topic: parsed.data.topic } },
      create: {
        userId: user.id,
        topic: parsed.data.topic,
        domain: parsed.data.domain || null,
        alertsEnabled: parsed.data.alertsEnabled ?? true,
      },
      update: {
        domain: parsed.data.domain || null,
        alertsEnabled: parsed.data.alertsEnabled ?? true,
      },
    });

    if (savedInterest.alertsEnabled) {
      await transaction.userRecommendationPreference.upsert({
        where: {
          userId_kind_value: { userId: user.id, kind: "TOPIC", value: savedInterest.topic },
        },
        create: { userId: user.id, kind: "TOPIC", value: savedInterest.topic },
        update: {},
      });
    } else {
      await transaction.userRecommendationPreference.deleteMany({
        where: { userId: user.id, kind: "TOPIC", value: savedInterest.topic },
      });
    }

    return savedInterest;
  });
  return NextResponse.json({ interest }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const body = await req.json();
  if (typeof body.id !== "string") return NextResponse.json({ error: "Identifiant requis." }, { status: 400 });
  await prisma.$transaction(async (transaction) => {
    const interest = await transaction.userInterest.findFirst({
      where: { id: body.id, userId: user.id },
      select: { topic: true },
    });
    if (!interest) return;
    await transaction.userInterest.deleteMany({ where: { id: body.id, userId: user.id } });
    await transaction.userRecommendationPreference.deleteMany({
      where: { userId: user.id, kind: "TOPIC", value: interest.topic },
    });
  });
  return NextResponse.json({ deleted: true });
}
