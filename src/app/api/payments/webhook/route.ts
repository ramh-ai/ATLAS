import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateBadgePdf, generateReceiptPdf } from "@/lib/pdf";
import { uploadBuffer } from "@/lib/storage";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";
import { generateOpaqueQrCode } from "@/lib/qr";

const webhookSchema = z.object({
  idempotencyKey: z.string().min(4),
  transactionId: z.string().min(1),
  status: z.enum(["SUCCEEDED", "FAILED", "GATEWAY_DOWN"]),
  externalRef: z.string().optional(),
});

/**
 * IN02: Idempotent payment confirmation webhook (SATIM / CIB / Dahabia).
 * - Failure or Gateway Down leaves registration status as PENDING so retry creates no duplicate.
 * - Replaying the same idempotencyKey (or an already SUCCEEDED transaction/registration) is strictly idempotent.
 * - Never stores card numbers or sensitive banking info.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = webhookSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Payload webhook invalide." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const tx = await prisma.paymentTransaction.findUnique({
      where: { id: d.transactionId },
      include: {
        registration: {
          include: {
            event: true,
            documents: true,
          },
        },
      },
    });

    if (!tx) {
      return NextResponse.json({ error: "Transaction introuvable." }, { status: 404 });
    }

    const reg = tx.registration;

    // Idempotency guard: if transaction already SUCCEEDED or registration already PAID
    if (tx.status === "SUCCEEDED" || reg.paymentStatus === "PAID") {
      return NextResponse.json({
        ok: true,
        idempotentReplay: true,
        registration: reg,
        transaction: tx,
      });
    }

    if (d.status === "FAILED" || d.status === "GATEWAY_DOWN") {
      const updatedTx = await prisma.paymentTransaction.update({
        where: { id: tx.id },
        data: {
          status: d.status,
          webhookPayloadJson: {
            idempotencyKey: d.idempotencyKey,
            status: d.status,
            simulatedAt: new Date().toISOString(),
          },
        },
      });

      // Keep registration PENDING so user can retry without duplicate
      const updatedReg = await prisma.registration.update({
        where: { id: reg.id },
        data: { paymentStatus: "PENDING" },
      });

      await recordAudit({
        actorId: reg.userId,
        action: `PAYMENT_${d.status}`,
        entityType: "Registration",
        entityId: reg.id,
        metadata: { gateway: tx.gateway, transactionId: tx.id },
      });

      await notifyUserAndEmail({
        userId: reg.userId,
        email: reg.email,
        title: `Paiement non abouti (${d.status}) — ${reg.event.title}`,
        message: `Votre tentative de paiement via ${tx.gateway} n'a pas abouti (${d.status}). Votre inscription reste enregistrée en attente de paiement : vous pouvez réessayer sans créer de doublon.`,
        link: `/registrations`,
      });

      return NextResponse.json({
        ok: true,
        paymentResult: d.status,
        registration: updatedReg,
        transaction: updatedTx,
      });
    }

    // Payment SUCCEEDED
    const externalRef =
      d.externalRef?.trim() || `${tx.gateway}-${Date.now().toString().slice(-6)}`;
    const paidAt = new Date();

    const updatedTx = await prisma.paymentTransaction.update({
      where: { id: tx.id },
      data: {
        status: "SUCCEEDED",
        externalRef,
        webhookPayloadJson: {
          idempotencyKey: d.idempotencyKey,
          status: "SUCCEEDED",
          externalRef,
          paidAt: paidAt.toISOString(),
        },
      },
    });

    const updatedReg = await prisma.registration.update({
      where: { id: reg.id },
      data: {
        paymentStatus: "PAID",
        transactionRef: externalRef,
        paidAt,
      },
    });

    // Generate IN03 Receipt PDF & IN04 Badge PDF idempotently (only if not yet generated)
    const hasReceipt = reg.documents.some((doc) => doc.type === "RECEIPT");
    const hasBadge = reg.documents.some((doc) => doc.type === "BADGE");
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001";

    if (!hasReceipt) {
      const receiptCode = `REC-${reg.event.slug.toUpperCase().slice(0, 8)}-${reg.id.slice(-5).toUpperCase()}`;
      const qrCode = generateOpaqueQrCode("REC");
      const recBuf = await generateReceiptPdf({
        eventTitle: reg.event.title,
        participantName: reg.fullName,
        participantEmail: reg.email,
        categoryLabel: reg.category,
        amount: reg.feeAmount,
        transactionRef: externalRef,
        paidAt,
        verificationCode: receiptCode,
      });
      const recKey = `documents/${reg.eventId}/${receiptCode}.pdf`;
      await uploadBuffer(recKey, recBuf, "application/pdf");
      await prisma.generatedDocument.create({
        data: {
          eventId: reg.eventId,
          type: "RECEIPT",
          targetName: reg.fullName,
          targetEmail: reg.email,
          verificationCode: receiptCode,
          qrCode,
          targetUserId: reg.userId,
          holderRole: "PARTICIPANT",
          qrLanguage: "fr",
          fileKey: recKey,
          registrationId: reg.id,
        },
      });
    }

    if (!hasBadge) {
      const badgeCode = `BDG-${reg.event.slug.toUpperCase().slice(0, 8)}-${reg.id.slice(-5).toUpperCase()}`;
      const qrCode = generateOpaqueQrCode("BDG");
      const bdgBuf = await generateBadgePdf({
        eventTitle: reg.event.title,
        eventDates: `${new Date(reg.event.startDate).toLocaleDateString("fr-FR")} - ${new Date(
          reg.event.endDate
        ).toLocaleDateString("fr-FR")}`,
        venue: reg.event.venue,
        participantName: reg.fullName,
        affiliation: reg.affiliation,
        categoryLabel: reg.category,
        verificationCode: badgeCode,
        qrTargetUrl: `${appUrl}/verify/${qrCode}`,
      });
      const bdgKey = `documents/${reg.eventId}/${badgeCode}.pdf`;
      await uploadBuffer(bdgKey, bdgBuf, "application/pdf");
      await prisma.generatedDocument.create({
        data: {
          eventId: reg.eventId,
          type: "BADGE",
          targetName: reg.fullName,
          targetEmail: reg.email,
          verificationCode: badgeCode,
          qrCode,
          targetUserId: reg.userId,
          holderRole: "PARTICIPANT",
          qrLanguage: "fr",
          fileKey: bdgKey,
          registrationId: reg.id,
        },
      });
    }

    await recordAudit({
      actorId: reg.userId,
      action: "PAYMENT_SUCCEEDED",
      entityType: "Registration",
      entityId: reg.id,
      metadata: { gateway: tx.gateway, externalRef, amount: reg.feeAmount },
    });

    await notifyUserAndEmail({
      userId: reg.userId,
      email: reg.email,
      title: `Paiement confirmé (${externalRef}) — ${reg.event.title}`,
      message: `Votre inscription (${reg.category}) d'un montant de ${reg.feeAmount} DZD est confirmée. Votre reçu PDF et votre badge QR sont disponibles dans votre espace.`,
      link: `/registrations`,
    });

    return NextResponse.json({
      ok: true,
      paymentResult: "SUCCEEDED",
      registration: updatedReg,
      transaction: updatedTx,
    });
  } catch (err) {
    console.error("[POST /api/payments/webhook]", err);
    return NextResponse.json({ error: "Erreur webhook paiement." }, { status: 500 });
  }
}
