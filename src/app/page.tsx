import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { HomeClient } from "@/components/HomeClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  const publishedEvents = await prisma.event.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { startDate: "asc" },
    include: {
      organizer: { select: { name: true, affiliation: true } },
      _count: { select: { themes: true, submissions: true, registrations: true } },
    },
  });

  return (
    <HomeClient
      isLoggedIn={Boolean(user)}
      publishedEvents={JSON.parse(JSON.stringify(publishedEvents))}
    />
  );
}
