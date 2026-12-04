import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canScanBadges } from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import { AtsScanClient } from "./AtsScanClient";

export const dynamic = "force-dynamic";

export default async function AtsScanPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canScanBadges(user.globalRole)) redirect("/dashboard");

  const paidRegistrations = await prisma.registration.findMany({
    where: { paymentStatus: "PAID" },
    orderBy: [{ checkedInAt: "desc" }, { createdAt: "desc" }],
    take: 40,
    include: {
      event: { select: { title: true, slug: true } },
      documents: true,
    },
  });

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
      }}
      title="Scan badges ATS (IN04 / IN05)"
      subtitle="Contrôle d'accès mobile (caméra QR ou saisie manuelle) et délivrance d'attestations"
    >
      <AtsScanClient registrations={JSON.parse(JSON.stringify(paidRegistrations))} />
    </AppShell>
  );
}
