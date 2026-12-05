import { prisma } from "@/lib/prisma";
import { VerifyCodeClient } from "./VerifyCodeClient";

export const dynamic = "force-dynamic";

export default async function VerifyCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const decoded = decodeURIComponent(code).trim();

  // Public verification: strictly project ONLY validity, type, recipient name, event title, and issue date.
  // ZERO other personal data (no email, affiliation, check-in timestamps, or venue).
  const doc = await prisma.generatedDocument.findUnique({
    where: { verificationCode: decoded },
    select: {
      type: true,
      status: true,
      holderRole: true,
      targetName: true,
      verificationCode: true,
      createdAt: true,
      event: { select: { title: true } },
    },
  });

  return (
    <VerifyCodeClient
      decoded={decoded}
      doc={doc ? JSON.parse(JSON.stringify(doc)) : null}
    />
  );
}
