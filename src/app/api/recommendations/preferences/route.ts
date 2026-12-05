import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { EVENT_TYPE_META } from "@/lib/event-rules";

const preferenceSchema = z.object({
  facultyIds: z.array(z.string().min(1)).max(100).default([]),
  eventTypes: z.array(z.string().refine((value) => Object.prototype.hasOwnProperty.call(EVENT_TYPE_META, value), "Type de manifestation invalide.")).max(20).default([]),
  departmentIds: z.array(z.string().min(1)).max(200).default([]),
  laboratoryIds: z.array(z.string().min(1)).max(300).default([]),
  topics: z.array(z.string().trim().min(2).max(191)).max(100).optional(),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const [preferences, legacyTopics, faculties] = await Promise.all([
    prisma.userRecommendationPreference.findMany({
      where: { userId: auth.user.id },
      orderBy: [{ kind: "asc" }, { value: "asc" }],
    }),
    prisma.userInterest.findMany({
      where: { userId: auth.user.id, alertsEnabled: true },
      select: { topic: true },
    }),
    prisma.faculty.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        departments: { orderBy: { name: "asc" }, select: { id: true, name: true, facultyId: true } },
        laboratories: { orderBy: { name: "asc" }, select: { id: true, name: true, facultyId: true, departmentId: true } },
      },
    }),
  ]);

  const valuesFor = (kind: string) => preferences.filter((preference) => preference.kind === kind).map((preference) => preference.value);
  return NextResponse.json({
    preferences: {
      facultyIds: valuesFor("FACULTY"),
      eventTypes: valuesFor("EVENT_TYPE"),
      departmentIds: valuesFor("DEPARTMENT"),
      laboratoryIds: valuesFor("LABORATORY"),
      topics: [...new Set([...valuesFor("TOPIC"), ...legacyTopics.map((interest) => interest.topic)])],
    },
    faculties,
    eventTypes: Object.entries(EVENT_TYPE_META).map(([value, meta]) => ({
      value,
      label: meta.labelFr,
    })),
  });
}

export async function PUT(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }
  const parsed = preferenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Préférences invalides." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const facultyIds = [...new Set(data.facultyIds)];
  const eventTypes = [...new Set(data.eventTypes)];
  const departmentIds = [...new Set(data.departmentIds)];
  const laboratoryIds = [...new Set(data.laboratoryIds)];
  const topics = data.topics
    ? [...new Set(data.topics.map((topic) => topic.trim()))]
    : undefined;

  const [faculties, departments, laboratories] = await Promise.all([
    prisma.faculty.count({ where: { id: { in: facultyIds } } }),
    prisma.department.count({ where: { id: { in: departmentIds } } }),
    prisma.laboratory.count({ where: { id: { in: laboratoryIds } } }),
  ]);
  if (
    faculties !== facultyIds.length ||
    departments !== departmentIds.length ||
    laboratories !== laboratoryIds.length
  ) {
    return NextResponse.json({ error: "Une faculté, un département ou un laboratoire sélectionné est invalide." }, { status: 400 });
  }

  const preferences = [
    ...facultyIds.map((value) => ({ userId: auth.user.id, kind: "FACULTY" as const, value })),
    ...eventTypes.map((value) => ({ userId: auth.user.id, kind: "EVENT_TYPE" as const, value })),
    ...departmentIds.map((value) => ({ userId: auth.user.id, kind: "DEPARTMENT" as const, value })),
    ...laboratoryIds.map((value) => ({ userId: auth.user.id, kind: "LABORATORY" as const, value })),
    ...(topics || []).map((value) => ({ userId: auth.user.id, kind: "TOPIC" as const, value })),
  ];

  await prisma.$transaction(async (transaction) => {
    await transaction.userRecommendationPreference.deleteMany({ where: { userId: auth.user.id } });
    if (preferences.length > 0) {
      await transaction.userRecommendationPreference.createMany({ data: preferences });
    }

    if (topics) {
      const existingInterests = await transaction.userInterest.findMany({
        where: { userId: auth.user.id },
        select: { id: true, topic: true },
      });
      const topicSet = new Set(topics);
      const interestsToRemove = existingInterests.filter((interest) => !topicSet.has(interest.topic));
      if (interestsToRemove.length > 0) {
        await transaction.userInterest.deleteMany({
          where: { id: { in: interestsToRemove.map((interest) => interest.id) } },
        });
      }
      for (const topic of topics) {
        await transaction.userInterest.upsert({
          where: { userId_topic: { userId: auth.user.id, topic } },
          create: { userId: auth.user.id, topic, alertsEnabled: true },
          update: { alertsEnabled: true },
        });
      }
    }
  });

  return NextResponse.json({ saved: preferences.length });
}
