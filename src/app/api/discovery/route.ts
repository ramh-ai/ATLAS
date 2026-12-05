import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { eventSearchText, includesTopic as hasTopic } from "@/lib/discovery";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  const params = req.nextUrl.searchParams;
  const search = params.get("search")?.trim() || "";
  const type = params.get("type");
  const format = params.get("format");
  const domain = params.get("domain");
  const language = params.get("language");
  const availability = params.get("availability");
  const dateFilter = params.get("date");
  const location = params.get("location");
  const participation = params.get("participation");
  const sort = params.get("sort") || "relevant";

  if (user && search) {
    await prisma.userSearchHistory.create({
      data: { userId: user.id, query: search.slice(0, 255) },
    });
  }

  const now = new Date();
  const events = await prisma.event.findMany({
    where: {
      status: "PUBLISHED",
      ...(type ? { type: type as never } : {}),
      ...(format ? { format: format as never } : {}),
      ...(domain ? { scientificDomain: { contains: domain } } : {}),
    },
    orderBy: { publishedAt: "desc" },
    include: {
      faculty: { select: { id: true, name: true, code: true } },
      department: { select: { id: true, name: true, code: true } },
      laboratory: { select: { id: true, name: true, code: true } },
      organizer: { select: { name: true, affiliation: true } },
      themes: { select: { title: true, titleEn: true, titleAr: true } },
      registrations: { select: { id: true } },
      _count: { select: { registrations: true, submissions: true } },
    },
  });

  let personalized = await Promise.resolve(
    user
      ? prisma.user.findUnique({
          where: { id: user.id },
          include: {
            userInterests: true,
            savedSearches: true,
            savedEvents: { select: { eventId: true } },
          },
        })
      : null
  );

  const filtered = events.filter((event) => {
    const text = eventSearchText(event);
    if (search && !text.includes(search.toLocaleLowerCase())) return false;
    if (location) {
      const locationText = [
        event.venue,
        event.faculty?.name,
        event.faculty?.code,
        event.department?.name,
        event.laboratory?.name,
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      if (!locationText.includes(location.toLocaleLowerCase())) return false;
    }
    if (language) {
      if (language === "ar" && !event.titleAr && !text.includes("arab")) return false;
      if (language === "en" && !event.titleEn) return false;
      if (language === "fr" && !event.title && !event.objectives) return false;
    }
    if (availability === "registration" && event.status !== "PUBLISHED") return false;
    if (availability === "papers" && !event.callOpen) return false;
    if (availability === "closed" && event.callOpen) return false;
    if (dateFilter === "upcoming" && event.startDate < now) return false;
    if (dateFilter === "week") {
      const end = new Date(now);
      end.setDate(end.getDate() + 7);
      if (event.startDate < now || event.startDate > end) return false;
    }
    if (dateFilter === "month") {
      const end = new Date(now);
      end.setMonth(end.getMonth() + 1);
      if (event.startDate < now || event.startDate > end) return false;
    }
    if (participation === "free") {
      if (event.feePresenter > 0 || event.feeListener > 0 || event.feeStudent > 0) return false;
    }
    if (participation === "paid") {
      if (event.feePresenter <= 0 && event.feeListener <= 0 && event.feeStudent <= 0) return false;
    }
    return true;
  });

  const recentSearches = personalized?.savedSearches.map((item) => item.query) ?? [];
  const savedEventIds = new Set(personalized?.savedEvents.map((item) => item.eventId) ?? []);
  const interests = personalized?.userInterests.map((interest) => interest.topic) ?? [];
  const preferredFormats = Array.isArray(personalized?.preferredFormats)
    ? personalized?.preferredFormats as string[]
    : [];

  const ranked = filtered.map((event) => {
    const text = eventSearchText(event);
    let score = 0;
    const matches: string[] = [];
    for (const topic of interests) {
      if (hasTopic(text, topic)) {
        score += 50;
        matches.push(topic);
      }
    }
    for (const query of recentSearches) {
      if (hasTopic(text, query)) {
        score += 30;
        if (!matches.includes(query)) matches.push(query);
      }
    }
    if (savedEventIds.has(event.id)) score += 15;
    if (preferredFormats.includes(event.format)) score += 20;
    if (event.callOpen) score += 5;
    score += Math.min(event._count.registrations, 100) / 10;

    return { event, score, matches };
  });

  if (sort === "newest") ranked.sort((a, b) => (b.event.publishedAt?.getTime() || 0) - (a.event.publishedAt?.getTime() || 0));
  else if (sort === "upcoming") ranked.sort((a, b) => a.event.startDate.getTime() - b.event.startDate.getTime());
  else if (sort === "popular") ranked.sort((a, b) => b.event._count.registrations - a.event._count.registrations);
  else ranked.sort((a, b) => b.score - a.score);

  const serialized = ranked.map(({ event, score, matches }) => ({
    ...JSON.parse(JSON.stringify(event)),
    score,
    matchReasons: matches,
  }));

  return NextResponse.json({
    events: serialized,
    count: serialized.length,
  });
}
