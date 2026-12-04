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

  const doc = await prisma.generatedDocument.findUnique({
    where: { verificationCode: decoded },
    include: {
      event: { select: { title: true, slug: true, startDate: true, endDate: true, venue: true } },
      registration: { select: { category: true, paymentStatus: true, checkedInAt: true } },
    },
  });

  return (
    <VerifyCodeClient
      decoded={decoded}
      doc={doc ? JSON.parse(JSON.stringify(doc)) : null}
    />
  );
}
