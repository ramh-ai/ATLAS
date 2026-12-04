import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const initiateSchema = z.object({
  registrationId: z.string().min(1),
  gateway: z.enum(["SATIM", "CIB", "DAHABIA"]).default("SATIM"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = initiateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Paramètres de paiement invalides." }, { status: 400 });
    }

    const reg = await prisma.registration.findUnique({
      where: { id: parsed.data.registrationId },
      include: { event: true },
    });
    if (!reg) {
      return NextResponse.json({ error: "Inscription introuvable." }, { status: 404 });
    }

    if (reg.paymentStatus === "PAID") {
      return NextResponse.json({
        alreadyPaid: true,
        registration: reg,
        message: "Cette inscription est déjà réglée.",
      });
    }

    // Reuse any open INITIATED transaction or create a fresh PaymentTransaction (never stores card data)
    const tx = await prisma.paymentTransaction.create({
      data: {
        registrationId: reg.id,
        gateway: parsed.data.gateway,
        amount: reg.feeAmount,
        status: "INITIATED",
        idempotencyKey: `tx-${reg.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      },
    });

    return NextResponse.json({
      transaction: tx,
      redirectUrl: `/payment/${tx.id}`,
    });
  } catch (err) {
    console.error("[POST /api/payments/initiate]", err);
    return NextResponse.json({ error: "Erreur lors de l'initialisation du paiement." }, { status: 500 });
  }
}
