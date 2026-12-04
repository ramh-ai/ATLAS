import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200 });
  }

  const committeeMemberships = await prisma.committeeMember.findMany({
    where: { userId: user.id },
    select: {
      id: true,
      eventId: true,
      role: true,
      isExternal: true,
      event: { select: { id: true, slug: true, title: true } },
    },
  });

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      affiliation: user.affiliation,
      globalRole: user.globalRole,
      committeeMemberships,
    },
  });
}
