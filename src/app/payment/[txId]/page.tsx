import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { MockGatewayClient } from "./MockGatewayClient";

export const dynamic = "force-dynamic";

export default async function PaymentGatewayPage({
  params,
}: {
  params: Promise<{ txId: string }>;
}) {
  const { txId } = await params;

  const tx = await prisma.paymentTransaction.findUnique({
    where: { id: txId },
    include: {
      registration: {
        include: {
          event: { select: { id: true, slug: true, title: true } },
        },
      },
    },
  });

  if (!tx) notFound();

  return <MockGatewayClient transaction={JSON.parse(JSON.stringify(tx))} />;
}
