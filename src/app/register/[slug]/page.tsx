import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { RegisterEventClient } from "./RegisterEventClient";

export const dynamic = "force-dynamic";

export default async function RegisterForEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await getSessionUser();

  const event = await prisma.event.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      startDate: true,
      endDate: true,
      venue: true,
      feePresenter: true,
      feeListener: true,
      feeStudent: true,
      accommodationQuota: true,
    },
  });

  if (!event || event.status !== "PUBLISHED") {
    notFound();
  }

  const usedAccommodation = await prisma.registration.count({
    where: { eventId: event.id, accommodationRequested: true },
  });

  return (
    <RegisterEventClient
      event={JSON.parse(JSON.stringify(event))}
      remainingAccommodation={Math.max(0, event.accommodationQuota - usedAccommodation)}
      defaultUser={
        user
          ? {
              name: user.name,
              email: user.email,
              affiliation: user.affiliation,
              globalRole: user.globalRole,
            }
          : null
      }
    />
  );
}
