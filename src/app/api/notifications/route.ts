import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const userEmail = auth.user.email.toLowerCase();
  const ownershipFilter = {
    OR: [
      { userId: auth.user.id },
      { userId: null, email: userEmail },
    ],
  };
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: ownershipFilter,
      select: {
        id: true,
        title: true,
        message: true,
        link: true,
        readAt: true,
        createdAt: true,
        eventId: true,
        sessionId: true,
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.notification.count({
      where: {
        readAt: null,
        ...ownershipFilter,
      },
    }),
  ]);

  return NextResponse.json({ notifications, unreadCount });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const userEmail = auth.user.email.toLowerCase();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }
  const requestedId = Reflect.get(body, "id");
  if (Reflect.has(body, "id") && typeof requestedId !== "string") {
    return NextResponse.json({ error: "Identifiant de notification invalide." }, { status: 400 });
  }
  const id = typeof requestedId === "string" ? requestedId : null;
  const ownershipFilter = {
    OR: [
      { userId: auth.user.id },
      { userId: null, email: userEmail },
    ],
  };

  if (id) {
    await prisma.notification.updateMany({
      where: {
        id,
        ...ownershipFilter,
      },
      data: { readAt: new Date() },
    });
  } else {
    await prisma.notification.updateMany({
      where: {
        readAt: null,
        ...ownershipFilter,
      },
      data: { readAt: new Date() },
    });
  }

  return NextResponse.json({ ok: true });
}
