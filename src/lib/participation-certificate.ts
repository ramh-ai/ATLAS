import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { generateCertificateA4LandscapePdf } from "@/lib/pdf-editions";
import { EVENT_TYPE_META } from "@/lib/event-rules";
import { getSystemSettings } from "@/lib/settings";
import { uploadBuffer } from "@/lib/storage";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";
import { buildVerificationUrl, generateOpaqueQrCode } from "@/lib/qr";

function isEventEnded(event: { endDate: Date; status: string }): boolean {
  return event.status === "CLOSED" || new Date() >= event.endDate;
}

export async function issueParticipationCertificate(
  registrationId: string,
  actorId?: string | null
) {
  const reg = await prisma.registration.findUnique({
    where: { id: registrationId },
    include: { event: { include: { faculty: true } } },
  });

  if (!reg) return { status: "not_found" as const };
  if (!isEventEnded(reg.event)) return { status: "event_not_ended" as const };
  if (reg.paymentStatus !== "PAID" || !(reg.checkedInAt || reg.onlineCheckedInAt)) {
    return { status: "not_eligible" as const };
  }

  const existing = await prisma.generatedDocument.findFirst({
    where: {
      eventId: reg.eventId,
      type: { in: ["CERT_PARTICIPATION", "CERTIFICATE"] },
      OR: [{ registrationId: reg.id }, { targetEmail: reg.email.toLowerCase() }],
    },
  });
  if (existing) {
    return { status: "issued" as const, document: existing, alreadyIssued: true };
  }

  const settings = await getSystemSettings();
  const code = `ATT-${crypto.randomBytes(12).toString("hex").toUpperCase()}`;
  const qrCode = generateOpaqueQrCode("ATT");
  const issuedAt = new Date();
  const facultyName = reg.event.faculty?.name || reg.event.organizingEntityType;
  const signatoryName =
    reg.event.signatoryName || reg.event.faculty?.signatoryName || settings.defaultSignatoryName;
  const signatoryTitle =
    reg.event.signatoryTitle || reg.event.faculty?.signatoryTitle || settings.defaultSignatoryTitle;
  const categoryRoleLabels: Record<string, string> = {
    PRESENTER: "Participant communicant",
    LISTENER: "Participant auditeur",
    STUDENT: "Participant étudiant",
    INVITED: "Conférencier invité",
    VOLUNTEER: "Participant bénévole",
  };
  const roleLabel = categoryRoleLabels[reg.category] || reg.category;

  const pdfBuf = await generateCertificateA4LandscapePdf({
    republicHeader: settings.republicHeader,
    ministryHeader: settings.ministryHeader,
    universityName: settings.universityName,
    facultyName,
    facultyLogoPath: reg.event.faculty?.logoPath,
    certificateTitle: "Attestation de participation",
    recipientName: reg.fullName,
    roleLabel,
    eventTitle: reg.event.title,
    eventTypeLabel: EVENT_TYPE_META[reg.event.type].labelFr,
    eventDates: `${new Date(reg.event.startDate).toLocaleDateString("fr-FR")} – ${new Date(
      reg.event.endDate
    ).toLocaleDateString("fr-FR")}`,
    venue: reg.event.venue,
    issuedAt,
    verificationCode: code,
    signatoryName,
    signatoryTitle,
    verifyUrl: buildVerificationUrl(qrCode),
  });

  const fileKey = `documents/${reg.eventId}/${code}.pdf`;
  await uploadBuffer(fileKey, pdfBuf, "application/pdf");

  const document = await prisma.generatedDocument.create({
    data: {
      eventId: reg.eventId,
      type: "CERT_PARTICIPATION",
      targetName: reg.fullName,
      targetEmail: reg.email.toLowerCase(),
      verificationCode: code,
      qrCode,
      targetUserId: reg.userId,
      holderRole: "PARTICIPANT",
      qrLanguage: "fr",
      fileKey,
      registrationId: reg.id,
      metadataJson: {
        roleLabel,
        facultyName,
        universityName: settings.universityName,
        signatoryName,
        signatoryTitle,
      },
    },
  });

  await recordAudit({
    actorId,
    action: "CERTIFICATE_ISSUED",
    entityType: "GeneratedDocument",
    entityId: document.id,
    after: { type: "CERT_PARTICIPATION", verificationCode: code },
  });

  await notifyUserAndEmail({
    userId: reg.userId,
    email: reg.email,
    title: `Attestation disponible — ${reg.event.title}`,
    message: `Votre attestation de participation est disponible (N° ${code}). Vérification publique : /verify/${code}`,
    link: "/documents",
  });

  return { status: "issued" as const, document, alreadyIssued: false };
}
