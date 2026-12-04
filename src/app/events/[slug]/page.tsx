import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PublicEventView } from "./PublicEventView";

// ISR cache for public event page (revalidated on N3 publish and updates)
export const revalidate = 60;

export default async function PublicEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const event = await prisma.event.findUnique({
    where: { slug },
    include: {
      organizer: { select: { name: true, affiliation: true } },
      themes: { orderBy: { sortOrder: "asc" } },
      committee: {
        orderBy: [{ role: "asc" }, { name: "asc" }],
        select: { id: true, name: true, affiliation: true, isExternal: true, role: true },
      },
      submissions: {
        where: { status: "ACCEPTED" },
        select: {
          id: true,
          number: true,
          title: true,
          theme: { select: { title: true, titleEn: true } },
        },
        orderBy: { number: "asc" },
      },
    },
  });

  // EV04: Published ONLY after N3 validation
  if (!event || event.status !== "PUBLISHED") {
    notFound();
  }

  return <PublicEventView event={JSON.parse(JSON.stringify(event))} />;
}
