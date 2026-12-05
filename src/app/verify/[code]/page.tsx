import { prisma } from "@/lib/prisma";
import { extractQrCode } from "@/lib/qr";
import { getSessionUser } from "@/lib/auth";
import { canScanBadgesForEvent } from "@/lib/rbac";
import { VerifyCodeClient } from "./VerifyCodeClient";

export const dynamic = "force-dynamic";

export default async function VerifyCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const decoded = extractQrCode(code);

  // Public verification exposes document details only, never contact or attendance data.
  const doc = await prisma.generatedDocument.findFirst({
    where: {
      OR: [{ verificationCode: decoded }, { qrCode: decoded }],
    },
    select: {
      type: true,
      status: true,
      holderRole: true,
      targetName: true,
      verificationCode: true,
      createdAt: true,
      event: { select: { id: true, title: true, endDate: true, status: true } },
    },
  });

  let canCheckIn = false;
  if (doc?.type === "BADGE" && doc.status === "VALID") {
    const user = await getSessionUser();
    if (user) canCheckIn = await canScanBadgesForEvent(user, doc.event.id);
  }

  const publicDoc = doc
    ? {
        type: doc.type,
        status: doc.status,
        holderRole: doc.holderRole,
        targetName: doc.targetName,
        verificationCode: doc.verificationCode,
        createdAt: doc.createdAt,
        event: { title: doc.event.title },
      }
    : null;
  const eventEnded = doc
    ? doc.event.status === "CLOSED" || new Date() >= doc.event.endDate
    : false;

  return (
    <VerifyCodeClient
      decoded={decoded}
      doc={publicDoc ? JSON.parse(JSON.stringify(publicDoc)) : null}
      canCheckIn={canCheckIn}
      eventEnded={eventEnded}
    />
  );
}
