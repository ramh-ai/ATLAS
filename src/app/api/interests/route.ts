import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const interestSchema = z.object({
  type: z.enum(["EVENT", "SUBMISSION"]),
  itemId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  }

  const parsed = interestSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Élément d'intérêt invalide." }, { status: 400 });
  }

  if (parsed.data.type === "EVENT") {
    const event = await prisma.event.findUnique({
      where: { id: parsed.data.itemId },
      select: { id: true },
    });
    if (!event) {
      return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
    }

    await prisma.savedEvent.upsert({
      where: { userId_eventId: { userId: user.id, eventId: event.id } },
      create: { userId: user.id, eventId: event.id },
      update: {},
    });
    return NextResponse.json({ saved: true });
  }

  const submission = await prisma.submission.findUnique({
    where: { id: parsed.data.itemId },
    select: { id: true, submittingUserId: true },
  });
  if (!submission || submission.submittingUserId !== user.id) {
    return NextResponse.json({ error: "Soumission introuvable." }, { status: 404 });
  }

  await prisma.savedSubmission.upsert({
    where: { userId_submissionId: { userId: user.id, submissionId: submission.id } },
    create: { userId: user.id, submissionId: submission.id },
    update: {},
  });
  return NextResponse.json({ saved: true });
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  }

  const parsed = interestSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Élément d'intérêt invalide." }, { status: 400 });
  }

  if (parsed.data.type === "EVENT") {
    await prisma.savedEvent.deleteMany({
      where: { userId: user.id, eventId: parsed.data.itemId },
    });
  } else {
    await prisma.savedSubmission.deleteMany({
      where: { userId: user.id, submissionId: parsed.data.itemId },
    });
  }

  return NextResponse.json({ saved: false });
}
