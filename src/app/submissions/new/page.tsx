import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { NewSubmissionForm } from "./NewSubmissionForm";

export const dynamic = "force-dynamic";

export default async function NewSubmissionPage({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string; parentSubmissionId?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const sp = await searchParams;
  const openEvents = await prisma.event.findMany({
    where: { status: "PUBLISHED", callOpen: true },
    include: { themes: { orderBy: { sortOrder: "asc" } } },
    orderBy: { startDate: "asc" },
  });

  const parentSub = sp.parentSubmissionId
    ? await prisma.submission.findFirst({
        where: { id: sp.parentSubmissionId, submittingUserId: user.id },
      })
    : null;

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
      }}
      title={parentSub ? `Version révisée (${parentSub.number})` : "Soumettre une communication (CO02)"}
      subtitle="Appel à communications — L'anonymat double-aveugle est assuré côté serveur"
    >
      <NewSubmissionForm
        events={JSON.parse(JSON.stringify(openEvents))}
        defaultEventId={sp.eventId || parentSub?.eventId || openEvents[0]?.id || ""}
        defaultName={user.name}
        defaultEmail={user.email}
        defaultAffiliation={user.affiliation}
        parentSubmission={parentSub ? JSON.parse(JSON.stringify(parentSub)) : null}
      />
    </AppShell>
  );
}
