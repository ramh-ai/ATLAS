import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/AppShell";
import { RegistrationsClient } from "./RegistrationsClient";

export const dynamic = "force-dynamic";

export default async function MyRegistrationsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const committeeMemberships = await prisma.committeeMember.findMany({
    where: { userId: user.id },
    include: { event: { select: { id: true, slug: true, title: true } } },
  });

  const [registrations, publishedEvents] = await Promise.all([
    prisma.registration.findMany({
      where: {
        OR: [{ userId: user.id }, { email: user.email }],
      },
      orderBy: { createdAt: "desc" },
      include: {
        event: { select: { id: true, slug: true, title: true, startDate: true, endDate: true, venue: true } },
        documents: { orderBy: { createdAt: "asc" } },
        transactions: { orderBy: { createdAt: "desc" }, take: 3 },
      },
    }),
    prisma.event.findMany({
      where: { status: "PUBLISHED" },
      select: { id: true, slug: true, title: true, feePresenter: true, feeListener: true, feeStudent: true },
      orderBy: { startDate: "asc" },
    }),
  ]);

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
        committeeMemberships: committeeMemberships.map((m) => ({
          id: m.id,
          eventId: m.eventId,
          role: m.role,
          event: m.event,
        })),
      }}
      title="Mes inscriptions & paiements (IN01–IN03 / W3)"
      subtitle="Gérez vos inscriptions, réglez via SATIM/CIB/Dahabia et téléchargez reçus, badges et attestations"
    >
      <div className="space-y-6">
        {publishedEvents.length > 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-medium text-slate-700">
              S&apos;inscrire à une manifestation ouverte :
            </span>
            <div className="flex flex-wrap gap-2">
              {publishedEvents.map((ev) => (
                <Link
                  key={ev.id}
                  href={`/register/${ev.slug}`}
                  className="px-3.5 py-2 rounded-lg bg-[#00843D] hover:bg-[#00662F] text-white text-xs font-semibold"
                >
                  S&apos;inscrire — {ev.title.slice(0, 35)}…
                </Link>
              ))}
            </div>
          </div>
        )}

        <RegistrationsClient registrations={JSON.parse(JSON.stringify(registrations))} />
      </div>
    </AppShell>
  );
}
