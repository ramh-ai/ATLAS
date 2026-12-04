import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { setSessionCookie } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const member = await prisma.committeeMember.findUnique({
    where: { inviteToken: token },
    include: { event: true },
  });

  if (!member) {
    return NextResponse.json({ error: "Lien d'invitation invalide ou expiré." }, { status: 404 });
  }

  let user = member.userId
    ? await prisma.user.findUnique({ where: { id: member.userId } })
    : await prisma.user.findUnique({ where: { email: member.email } });

  if (!user) {
    const passwordHash = await bcrypt.hash("Invite2026!", 10);
    user = await prisma.user.create({
      data: {
        email: member.email,
        passwordHash,
        name: member.name,
        affiliation: member.affiliation,
        globalRole: "EXTERNAL",
      },
    });
  }

  await prisma.committeeMember.update({
    where: { id: member.id },
    data: {
      userId: user.id,
      inviteAcceptedAt: member.inviteAcceptedAt ?? new Date(),
    },
  });

  await setSessionCookie(user);
  await recordAudit({
    actorId: user.id,
    action: "COMMITTEE_INVITE_ACCEPTED",
    entityType: "CommitteeMember",
    entityId: member.id,
    metadata: { eventId: member.eventId },
  });

  return NextResponse.json({ ok: true, eventId: member.eventId, redirectTo: "/reviews" });
}
