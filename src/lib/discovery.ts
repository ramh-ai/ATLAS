import type { Event } from "@prisma/client";
import { prisma } from "./prisma";

export interface DiscoveryEvent {
  id: string;
  slug: string;
  title: string;
  titleEn: string | null;
  titleAr: string | null;
  type: string;
  format: string;
  startDate: Date;
  endDate: Date;
  venue: string;
  objectives: string;
  objectivesEn: string | null;
  scientificDomain: string | null;
  tagsJson: unknown;
  themes: Array<{ title: string; titleEn: string | null; titleAr: string | null }>;
  faculty: { id: string; name: string; code: string } | null;
  department: { id: string; name: string; code: string } | null;
  laboratory: { id: string; name: string; code: string } | null;
  feePresenter: number;
  feeListener: number;
  feeStudent: number;
  callOpen: boolean;
  publishedAt: Date | null;
}

export function eventSearchText(event: Pick<DiscoveryEvent,
  "title" | "titleEn" | "objectives" | "objectivesEn" | "scientificDomain" | "tagsJson" | "themes"
>) {
  const tags = Array.isArray(event.tagsJson)
    ? event.tagsJson.filter((tag): tag is string => typeof tag === "string")
    : [];
  const themes = event.themes.flatMap((theme) => [theme.title, theme.titleEn, theme.titleAr].filter(Boolean));
  return [
    event.title,
    event.titleEn,
    event.objectives,
    event.objectivesEn,
    event.scientificDomain,
    ...tags,
    ...themes,
  ].filter(Boolean).join(" ").toLocaleLowerCase();
}

export function includesTopic(text: string, topic: string) {
  const normalizedText = text.trim().toLocaleLowerCase();
  const normalizedTopic = topic.trim().toLocaleLowerCase();
  if (normalizedTopic.length <= 1) return false;
  if (normalizedText.includes(normalizedTopic)) return true;
  if (normalizedTopic === "ai") {
    return normalizedText.includes("artificial intelligence");
  }
  return false;
}

type MatchableEvent = Pick<
  Event,
  "id" | "slug" | "title" | "type" | "status" | "publishedAt" | "facultyId" | "departmentId" | "laboratoryId"
>;

function matchesPreference(
  preference: { kind: string; value: string },
  event: MatchableEvent,
  text: string
) {
  switch (preference.kind) {
    case "FACULTY":
      return event.facultyId === preference.value;
    case "EVENT_TYPE":
      return event.type === preference.value;
    case "DEPARTMENT":
      return event.departmentId === preference.value;
    case "LABORATORY":
      return event.laboratoryId === preference.value;
    case "TOPIC":
      return includesTopic(text, preference.value);
    default:
      return false;
  }
}

async function notifyMatchingUsers({
  event,
  text,
  entityId,
  entityTitle,
  sessionId,
}: {
  event: MatchableEvent;
  text: string;
  entityId: string;
  entityTitle: string;
  sessionId?: string;
}) {
  const users = await prisma.user.findMany({
    where: { interestNotificationsEnabled: true },
    include: {
      recommendationPreferences: true,
      userInterests: { where: { alertsEnabled: true } },
      savedSearches: { where: { alertsEnabled: true } },
    },
  });

  const notifications = users.flatMap((user) => {
    const matchedPreferences = new Set<string>();
    for (const preference of user.recommendationPreferences) {
      if (matchesPreference(preference, event, text)) {
        matchedPreferences.add(preference.value);
      }
    }
    for (const interest of user.userInterests) {
      if (includesTopic(text, interest.topic)) {
        matchedPreferences.add(interest.topic);
      }
      if (interest.domain && includesTopic(text, interest.domain)) {
        matchedPreferences.add(interest.domain);
      }
    }
    for (const savedSearch of user.savedSearches) {
      if (includesTopic(text, savedSearch.query)) matchedPreferences.add(savedSearch.query);
    }

    if (matchedPreferences.size === 0) return [];
    return [{
      userId: user.id,
      email: user.email,
      eventId: event.id,
      sessionId: sessionId ?? null,
      dedupeKey: `recommendation:${sessionId ? "session" : "event"}:${entityId}:user:${user.id}`,
      title: sessionId
        ? `Nouvelle session recommandée : ${entityTitle}`
        : `Nouvelle manifestation recommandée : ${entityTitle}`,
      message: sessionId
        ? `La session « ${entityTitle} » correspond à vos préférences (${[...matchedPreferences].join(", ")}).`
        : `Cette manifestation correspond à vos préférences (${[...matchedPreferences].join(", ")}).`,
      link: `/events/${event.slug}${sessionId ? `#session-${sessionId}` : ""}`,
    }];
  });

  if (notifications.length === 0) return 0;
  const result = await prisma.notification.createMany({
    data: notifications,
    skipDuplicates: true,
  });
  return result.count;
}

export async function notifyPublishedEventMatches(eventId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      themes: { select: { title: true, titleEn: true, titleAr: true } },
      faculty: { select: { id: true, name: true, code: true } },
      department: { select: { id: true, name: true, code: true } },
      laboratory: { select: { id: true, name: true, code: true } },
    },
  });
  if (!event || event.status !== "PUBLISHED" || !event.publishedAt) return 0;

  return notifyMatchingUsers({
    event,
    text: `${eventSearchText(event)} ${event.type}`.toLocaleLowerCase(),
    entityId: event.id,
    entityTitle: event.title,
  });
}

export async function notifyPublishedSessionMatches(sessionId: string) {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: {
      theme: { select: { title: true, titleEn: true, titleAr: true } },
      event: {
        include: {
          themes: { select: { title: true, titleEn: true, titleAr: true } },
          faculty: { select: { id: true, name: true, code: true } },
          department: { select: { id: true, name: true, code: true } },
          laboratory: { select: { id: true, name: true, code: true } },
        },
      },
    },
  });
  if (
    !session ||
    !session.publishedAt ||
    session.event.status !== "PUBLISHED" ||
    !session.event.publishedAt
  ) {
    return 0;
  }

  const eventText = eventSearchText(session.event);
  const sessionText = [
    session.title,
    session.type,
    session.theme?.title,
    session.theme?.titleEn,
    session.theme?.titleAr,
  ].filter(Boolean).join(" ");

  return notifyMatchingUsers({
    event: session.event,
    text: `${eventText} ${sessionText}`.toLocaleLowerCase(),
    entityId: session.id,
    entityTitle: session.title,
    sessionId: session.id,
  });
}
