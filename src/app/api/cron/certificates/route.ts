import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { issueParticipationCertificate } from "@/lib/participation-certificate";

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
    console.error("[cron/certificates] CRON_SECRET is not configured.");
    return NextResponse.json({ error: "Cron authorization is not configured." }, { status: 500 });
  }
  if (!isAuthorized(request, secret)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const eventId = request.nextUrl.searchParams.get("eventId") || undefined;
  const registrations = await prisma.registration.findMany({
    where: {
      eventId,
      paymentStatus: "PAID",
      OR: [{ checkedInAt: { not: null } }, { onlineCheckedInAt: { not: null } }],
      event: {
        OR: [{ status: "CLOSED" }, { endDate: { lte: new Date() } }],
      },
      documents: {
        none: { type: { in: ["CERT_PARTICIPATION", "CERTIFICATE"] } },
      },
    },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
  });

  let issued = 0;
  let alreadyIssued = 0;
  const errors: string[] = [];

  for (const registration of registrations) {
    try {
      const result = await issueParticipationCertificate(registration.id);
      if (result.status === "issued") {
        if (result.alreadyIssued) alreadyIssued += 1;
        else issued += 1;
      }
    } catch (error) {
      console.error(
        `[cron/certificates] Failed to issue participation certificate for registration ${registration.id}:`,
        error
      );
      errors.push(registration.id);
    }
  }

  return NextResponse.json(
    { processed: registrations.length, issued, alreadyIssued, errors },
    { status: errors.length > 0 ? 500 : 200 }
  );
}
