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
      format: true,
      status: true,
      startDate: true,
      endDate: true,
      venue: true,
      capacityInPerson: true,
      feePresenter: true,
      feeListener: true,
      feeStudent: true,
      feePresenterOnline: true,
      feeListenerOnline: true,
      feeStudentOnline: true,
      accommodationQuota: true,
    },
  });

  if (!event || event.status !== "PUBLISHED") {
    notFound();
  }

  const [usedAccommodation, usedInPerson] = await Promise.all([
    prisma.registration.count({
      where: { eventId: event.id, accommodationRequested: true },
    }),
    prisma.registration.count({
      where: { eventId: event.id, attendanceMode: "IN_PERSON" },
    }),
  ]);

  return (
    <RegisterEventClient
      event={JSON.parse(JSON.stringify(event))}
      remainingAccommodation={Math.max(0, event.accommodationQuota - usedAccommodation)}
      remainingInPerson={Math.max(0, event.capacityInPerson - usedInPerson)}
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
