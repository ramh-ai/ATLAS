import { getSessionUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ExploreClient } from "./ExploreClient";

export const dynamic = "force-dynamic";

export default async function ExplorePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const [committeeMemberships, volunteer, savedEvents, interests, publishedEvents] = await Promise.all([
    prisma.committeeMember.findMany({
      where: { userId: user.id },
      include: { event: { select: { id: true, slug: true, title: true } } },
    }),
    prisma.organizingCommitteeMember.findFirst({ where: { userId: user.id, role: "VOLUNTEER" } }),
    prisma.savedEvent.findMany({ where: { userId: user.id }, select: { eventId: true } }),
    prisma.userInterest.findMany({ where: { userId: user.id }, select: { topic: true } }),
    prisma.event.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      include: {
        faculty: { select: { name: true, code: true } },
        department: { select: { name: true, code: true } },
        laboratory: { select: { name: true, code: true } },
        themes: { select: { title: true, titleEn: true, titleAr: true } },
        _count: { select: { registrations: true, submissions: true } },
      },
    }),
  ]);
  const interestTopics = interests.map((interest) => interest.topic.toLocaleLowerCase());
  const initialEvents = publishedEvents.map((event) => {
    const text = [
      event.title,
      event.titleEn,
      event.objectives,
      event.scientificDomain,
      ...event.themes.flatMap((theme) => [theme.title, theme.titleEn, theme.titleAr]),
    ].filter(Boolean).join(" ").toLocaleLowerCase();
    const matchReasons = interestTopics.filter((topic) => text.includes(topic));
    return {
      ...JSON.parse(JSON.stringify(event)),
      score: matchReasons.length * 50,
      matchReasons,
    };
  }).sort((a, b) => b.score - a.score);

  return (
    <ExploreClient
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
        isVolunteer: Boolean(volunteer),
        committeeMemberships: committeeMemberships.map((membership) => ({
          id: membership.id,
          eventId: membership.eventId,
          role: membership.role,
          event: membership.event,
        })),
      }}
      initialEvents={initialEvents as never[]}
      savedEventIds={savedEvents.map((saved) => saved.eventId)}
    />
  );
}
