import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

const preferenceSchema = z.object({
  preferredLanguages: z.array(z.enum(["fr", "en", "ar"])).optional(),
  preferredFormats: z.array(z.enum(["IN_PERSON", "HYBRID", "ONLINE"])).optional(),
  interestNotificationsEnabled: z.boolean().optional(),
  emailNotificationsEnabled: z.boolean().optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const [profile, interests, searches, history] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        preferredLanguages: true,
        preferredFormats: true,
        interestNotificationsEnabled: true,
        emailNotificationsEnabled: true,
      },
    }),
    prisma.userInterest.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.savedSearch.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.userSearchHistory.findMany({
      where: { userId: user.id },
      orderBy: { searchedAt: "desc" },
      take: 10,
    }),
  ]);
  return NextResponse.json({ profile, interests, searches, history });
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const parsed = preferenceSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Préférences invalides." }, { status: 400 });
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(parsed.data.preferredLanguages !== undefined
        ? { preferredLanguages: parsed.data.preferredLanguages }
        : {}),
      ...(parsed.data.preferredFormats !== undefined
        ? { preferredFormats: parsed.data.preferredFormats }
        : {}),
      ...(parsed.data.interestNotificationsEnabled !== undefined
        ? { interestNotificationsEnabled: parsed.data.interestNotificationsEnabled }
        : {}),
      ...(parsed.data.emailNotificationsEnabled !== undefined
        ? { emailNotificationsEnabled: parsed.data.emailNotificationsEnabled }
        : {}),
    },
  });
  return NextResponse.json({ profile: updated });
}
