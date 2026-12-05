import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { processRg08Event } from "@/lib/rg08";

export const dynamic = "force-dynamic";

function isAuthorized(request: NextRequest, secret: string): boolean {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;

  const provided = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[cron/rg08] CRON_SECRET is not configured.");
    return NextResponse.json({ error: "Cron authorization is not configured." }, { status: 500 });
  }
  if (!isAuthorized(request, secret)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const events = await prisma.event.findMany({
    where: {
      status: "PUBLISHED",
      submissions: {
        some: { status: { in: ["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"] } },
      },
    },
    select: { id: true },
  });

  const results = [];
  const errors: string[] = [];
  for (const event of events) {
    try {
      results.push(
        await processRg08Event({
          eventId: event.id,
          mode: "auto",
        })
      );
    } catch (error) {
      console.error(`[cron/rg08] Failed to process event ${event.id}:`, error);
      errors.push(event.id);
    }
  }

  return NextResponse.json(
    {
      processedEvents: events.length,
      remindersSent: results.filter(
        (result) => result.action === "remind" && result.unpaidCount > 0
      ).length,
      submissionsWithdrawn: results.reduce((sum, result) => sum + result.withdrawnCount, 0),
      errors,
    },
    { status: errors.length > 0 ? 500 : 200 }
  );
}
