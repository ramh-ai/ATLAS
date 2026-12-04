import { prisma } from "@/lib/prisma";
import { InviteAcceptClient } from "./InviteAcceptClient";

export const dynamic = "force-dynamic";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const member = await prisma.committeeMember.findUnique({
    where: { inviteToken: token },
    include: { event: { select: { title: true, type: true, startDate: true, endDate: true, venue: true } } },
  });

  if (!member) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <h1 className="text-xl font-bold text-slate-900">Invitation introuvable</h1>
          <p className="text-sm text-slate-600 mt-2">
            Ce lien d&apos;invitation au comité scientifique est invalide ou a expiré.
          </p>
        </div>
      </div>
    );
  }

  return (
    <InviteAcceptClient
      token={token}
      memberName={member.name}
      memberEmail={member.email}
      memberAffiliation={member.affiliation}
      role={member.role}
      eventTitle={member.event.title}
      venue={member.event.venue}
      dates={`${new Date(member.event.startDate).toLocaleDateString("fr-FR")} – ${new Date(
        member.event.endDate
      ).toLocaleDateString("fr-FR")}`}
    />
  );
}
