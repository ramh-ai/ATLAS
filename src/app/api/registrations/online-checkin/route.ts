import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { issueParticipationCertificate } from "@/lib/participation-certificate";

async function processOnlineCheckin(token: string) {
  const reg = await prisma.registration.findUnique({
    where: { onlineCheckinToken: token },
    include: {
      event: { select: { id: true, slug: true, title: true } },
    },
  });

  if (!reg) {
    return { status: 404 as const, body: { valid: false, error: "Lien de connexion personnel invalide." } };
  }

  if (reg.paymentStatus !== "PAID") {
    return {
      status: 402 as const,
      body: { valid: false, error: "Votre inscription n'est pas encore réglée." },
    };
  }

  const now = new Date();
  const alreadyCheckedIn = Boolean(reg.checkedInAt);
  const updated = alreadyCheckedIn
    ? reg
    : await prisma.registration.update({
        where: { id: reg.id },
        data: {
          onlineCheckedInAt: now,
          checkedInAt: now,
        },
      });

  if (!alreadyCheckedIn) {
    await recordAudit({
      actorId: reg.userId,
      action: "ONLINE_LINK_CHECKIN",
      entityType: "Registration",
      entityId: reg.id,
      metadata: { eventId: reg.eventId, email: reg.email },
    });
  }

  let certificate:
    | { id: string; verificationCode: string; alreadyIssued: boolean }
    | undefined;
  let certificateIssueError: string | undefined;
  try {
    const result = await issueParticipationCertificate(updated.id, reg.userId);
    if (result.status === "issued") {
      certificate = {
        id: result.document.id,
        verificationCode: result.document.verificationCode,
        alreadyIssued: result.alreadyIssued,
      };
    }
  } catch (error) {
    console.error(
      `[registrations/online-checkin] Failed to issue participation certificate for registration ${updated.id}:`,
      error
    );
    certificateIssueError = "Le pointage est validé, mais l'attestation n'a pas pu être générée.";
  }

  return {
    status: 200 as const,
    body: {
      valid: true,
      alreadyCheckedIn,
      certificate,
      certificateIssueError,
      event: reg.event,
      registration: {
        id: updated.id,
        fullName: updated.fullName,
        email: updated.email,
        category: updated.category,
        checkedInAt: updated.checkedInAt,
        onlineCheckedInAt: updated.onlineCheckedInAt,
      },
    },
  };
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!token) return NextResponse.json({ error: "token requis" }, { status: 400 });
  const result = await processOnlineCheckin(token);
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const token = String(body.token || "");
  if (!token) return NextResponse.json({ error: "token requis" }, { status: 400 });
  const result = await processOnlineCheckin(token);
  return NextResponse.json(result.body, { status: result.status });
}
