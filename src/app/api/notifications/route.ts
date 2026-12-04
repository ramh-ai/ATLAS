import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const notifications = await prisma.notification.findMany({
    where: {
      OR: [{ userId: auth.user.id }, { email: auth.user.email }],
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return NextResponse.json({ notifications });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : null;

  if (id) {
    await prisma.notification.updateMany({
      where: {
        id,
        OR: [{ userId: auth.user.id }, { email: auth.user.email }],
      },
      data: { readAt: new Date() },
    });
  } else {
    await prisma.notification.updateMany({
      where: {
        readAt: null,
        OR: [{ userId: auth.user.id }, { email: auth.user.email }],
      },
      data: { readAt: new Date() },
    });
  }

  return NextResponse.json({ ok: true });
}
