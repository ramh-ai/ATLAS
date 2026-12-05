import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

const searchSchema = z.object({
  query: z.string().trim().min(2).max(255),
  filters: z.record(z.string(), z.unknown()).optional(),
  alertsEnabled: z.boolean().optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const searches = await prisma.savedSearch.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ searches });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const parsed = searchSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Recherche invalide." }, { status: 400 });
  const search = await prisma.savedSearch.upsert({
    where: { userId_query: { userId: user.id, query: parsed.data.query } },
    create: {
      userId: user.id,
      query: parsed.data.query,
      ...(parsed.data.filters
        ? { filtersJson: parsed.data.filters as Prisma.InputJsonObject }
        : {}),
      alertsEnabled: parsed.data.alertsEnabled ?? true,
    },
    update: {
      ...(parsed.data.filters
        ? { filtersJson: parsed.data.filters as Prisma.InputJsonObject }
        : {}),
      alertsEnabled: parsed.data.alertsEnabled ?? true,
    },
  });
  return NextResponse.json({ search }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const body = await req.json();
  if (typeof body.id !== "string") return NextResponse.json({ error: "Identifiant requis." }, { status: 400 });
  await prisma.savedSearch.deleteMany({ where: { id: body.id, userId: user.id } });
  return NextResponse.json({ deleted: true });
}
