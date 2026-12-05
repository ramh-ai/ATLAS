import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canScanBadgesForEvent } from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import { AtsScanClient } from "./AtsScanClient";

export const dynamic = "force-dynamic";

export default async function AtsScanPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!(await canScanBadgesForEvent(user))) redirect("/dashboard");

  const paidRegistrations = await prisma.registration.findMany({
    where: { paymentStatus: "PAID" },
    orderBy: [{ checkedInAt: "desc" }, { onlineCheckedInAt: "desc" }, { createdAt: "desc" }],
    take: 40,
    include: {
      event: { select: { title: true, slug: true, endDate: true, status: true } },
      documents: true,
    },
  });

  const isVolunteer = Boolean(
    await prisma.organizingCommitteeMember.findFirst({
      where: { userId: user.id, role: "VOLUNTEER" },
    })
  );

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
        isVolunteer,
      }}
      title="Scan badges ATS & Bénévoles"
      subtitle="Contrôle d'accès mobile (caméra QR ou saisie manuelle) et délivrance d'attestations"
    >
      <AtsScanClient registrations={JSON.parse(JSON.stringify(paidRegistrations))} />
    </AppShell>
  );
}
