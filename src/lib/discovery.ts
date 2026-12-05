import type { Event, User } from "@prisma/client";
import { prisma } from "./prisma";
import { notifyUserAndEmail } from "./email";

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
  if (!event || event.status !== "PUBLISHED") return 0;

  const text = eventSearchText(event);
  const users = await prisma.user.findMany({
    where: { interestNotificationsEnabled: true },
    include: {
      userInterests: { where: { alertsEnabled: true } },
      savedSearches: { where: { alertsEnabled: true } },
    },
  });

  let notifications = 0;
  for (const user of users) {
    const matchedTopics = new Set<string>();
    for (const interest of user.userInterests) {
      if (includesTopic(text, interest.topic) || (interest.domain && includesTopic(text, interest.domain))) {
        matchedTopics.add(interest.topic);
      }
    }
    for (const savedSearch of user.savedSearches) {
      if (includesTopic(text, savedSearch.query)) matchedTopics.add(savedSearch.query);
    }
    if (user.preferredFormats && Array.isArray(user.preferredFormats) && user.preferredFormats.includes(event.format)) {
      // Preferred formats strengthen matching but do not create a notification alone.
    }

    for (const topic of matchedTopics) {
      const existing = await prisma.eventNotificationMatch.findUnique({
        where: {
          userId_eventId_matchedTopic: {
            userId: user.id,
            eventId: event.id,
            matchedTopic: topic,
          },
        },
      });
      if (existing) continue;

      await prisma.eventNotificationMatch.create({
        data: {
          userId: user.id,
          eventId: event.id,
          matchedTopic: topic,
        },
      });
      await notifyUserAndEmail({
        userId: user.id,
        email: user.email,
        title: `Nouvelle manifestation correspondant à "${topic}" : ${event.title}`,
        message: `Une nouvelle manifestation correspondant à votre intérêt "${topic}" vient d'être publiée. Consultez sa page pour découvrir les modalités et vous inscrire.`,
        link: `/events/${event.slug}`,
        emailEnabled: user.emailNotificationsEnabled,
      });
      notifications++;
    }
  }
  return notifications;
}
