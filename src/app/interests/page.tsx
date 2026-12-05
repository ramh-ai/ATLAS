import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { InterestsClient } from "./InterestsClient";

export const dynamic = "force-dynamic";

export default async function InterestsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [committeeMemberships, volunteer, savedEvents, savedSubmissions] = await Promise.all([
    prisma.committeeMember.findMany({
      where: { userId: user.id },
      include: { event: { select: { id: true, slug: true, title: true } } },
    }),
    prisma.organizingCommitteeMember.findFirst({
      where: { userId: user.id, role: "VOLUNTEER" },
      select: { id: true },
    }),
    prisma.savedEvent.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        event: {
          select: {
            id: true,
            slug: true,
            title: true,
            titleEn: true,
            titleAr: true,
            type: true,
            status: true,
            startDate: true,
            endDate: true,
            venue: true,
          },
        },
      },
    }),
    prisma.savedSubmission.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        submission: {
          select: {
            id: true,
            number: true,
            title: true,
            status: true,
            version: true,
            event: { select: { title: true } },
          },
        },
      },
    }),
  ]);

  return (
    <InterestsClient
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
      events={JSON.parse(JSON.stringify(savedEvents.map((saved) => saved.event)))}
      submissions={JSON.parse(JSON.stringify(savedSubmissions.map((saved) => saved.submission)))}
    />
  );
}
