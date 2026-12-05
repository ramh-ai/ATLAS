import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canExportEditions, canScanBadgesForEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { generateCertificateA4LandscapePdf } from "@/lib/pdf-editions";
import { EVENT_TYPE_META } from "@/lib/event-rules";
import { getSystemSettings } from "@/lib/settings";
import { uploadBuffer } from "@/lib/storage";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";
import { generateOpaqueQrCode } from "@/lib/qr";

const issueSchema = z.object({
  certificateType: z
    .enum([
      "CERT_PARTICIPATION",
      "CERT_COMMUNICATION",
      "CERT_EVALUATOR",
      "CERT_ORGANIZING",
      "CERT_VOLUNTEER",
    ])
    .default("CERT_PARTICIPATION"),
  registrationId: z.string().optional(),
  submissionId: z.string().optional(),
  committeeMemberId: z.string().optional(),
  organizingMemberId: z.string().optional(),
});

function generateRandomVerifyCode(): string {
  return `ATT-${crypto.randomBytes(12).toString("hex").toUpperCase()}`;
}

function isEventEnded(event: { endDate: Date; status: string }): boolean {
  return event.status === "CLOSED" || new Date() >= new Date(event.endDate);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = issueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Paramètres d'attestation invalides." }, { status: 400 });
  }

  const d = parsed.data;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const settings = await getSystemSettings();

  // 1. Participation certificate (ONLY after event ends, and ONLY for checked-in participants — in-person or online)
  if (d.certificateType === "CERT_PARTICIPATION") {
    if (!d.registrationId) {
      return NextResponse.json({ error: "registrationId requis." }, { status: 400 });
    }
    const reg = await prisma.registration.findUnique({
      where: { id: d.registrationId },
      include: {
        event: { include: { faculty: true } },
        documents: true,
      },
    });
    if (!reg) return NextResponse.json({ error: "Inscription introuvable." }, { status: 404 });

    const isOwner =
      reg.userId === auth.user.id || reg.email.toLowerCase() === auth.user.email.toLowerCase();
    if (!isOwner && !(await canScanBadgesForEvent(auth.user, reg.eventId))) {
      return forbiddenResponse();
    }

    if (!isEventEnded(reg.event)) {
      return NextResponse.json(
        { error: "Aucune attestation ne peut être délivrée avant la fin de la manifestation." },
        { status: 400 }
      );
    }

    const isPresent = Boolean(reg.checkedInAt || reg.onlineCheckedInAt);
    if (reg.paymentStatus !== "PAID" || !isPresent) {
      return NextResponse.json(
        {
          error:
            "Un absent ne reçoit pas d'attestation de participation : paiement et pointage de présence (sur place ou en ligne) requis.",
        },
        { status: 400 }
      );
    }

    // Deduplication: 1 participation certificate per person, event, and type
    const existing = await prisma.generatedDocument.findFirst({
      where: {
        eventId: reg.eventId,
        type: { in: ["CERT_PARTICIPATION", "CERTIFICATE"] },
        OR: [{ registrationId: reg.id }, { targetEmail: reg.email.toLowerCase() }],
      },
    });
    if (existing) {
      return NextResponse.json({ document: existing, alreadyIssued: true });
    }

    const code = generateRandomVerifyCode();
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

    const pdfBuf = await generateCertificateA4LandscapePdf({
      republicHeader: settings.republicHeader,
      ministryHeader: settings.ministryHeader,
      universityName: settings.universityName,
      facultyName,
      facultyLogoPath: reg.event.faculty?.logoPath,
      certificateTitle: "Attestation de participation",
      recipientName: reg.fullName,
      roleLabel: categoryRoleLabels[reg.category] || reg.category,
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
      verifyUrl: `${appUrl}/verify/${qrCode}`,
    });

    const fileKey = `documents/${reg.eventId}/${code}.pdf`;
    await uploadBuffer(fileKey, pdfBuf, "application/pdf");

    const doc = await prisma.generatedDocument.create({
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
          roleLabel: categoryRoleLabels[reg.category] || reg.category,
          facultyName,
          universityName: settings.universityName,
          signatoryName,
          signatoryTitle,
        },
      },
    });

    await recordAudit({
      actorId: auth.user.id,
      action: "CERTIFICATE_ISSUED",
      entityType: "GeneratedDocument",
      entityId: doc.id,
      after: { type: "CERT_PARTICIPATION", verificationCode: code },
    });

    await notifyUserAndEmail({
      userId: reg.userId,
      email: reg.email,
      title: `Attestation disponible — ${reg.event.title}`,
      message: `Votre attestation de participation est disponible (N° ${code}). Vérification publique : /verify/${code}`,
      link: `/documents`,
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  }

  // 2. Communication certificate (ONLY after event ends, and ONLY if session took place)
  if (d.certificateType === "CERT_COMMUNICATION") {
    if (!d.submissionId) return NextResponse.json({ error: "submissionId requis." }, { status: 400 });

    const sub = await prisma.submission.findUnique({
      where: { id: d.submissionId },
      include: {
        event: { include: { faculty: true } },
        submittingUser: true,
        sessionPresentations: { include: { session: true } },
        documents: true,
      },
    });
    if (!sub) return NextResponse.json({ error: "Soumission introuvable." }, { status: 404 });

    const isAuthor = sub.submittingUserId === auth.user.id;
    if (!isAuthor && !canExportEditions(auth.user, sub.event)) {
      return forbiddenResponse();
    }

    if (!isEventEnded(sub.event)) {
      return NextResponse.json(
        { error: "Aucune attestation ne peut être délivrée avant la fin de la manifestation." },
        { status: 400 }
      );
    }

    if (!["ACCEPTED", "ACCEPTED_ORAL", "ACCEPTED_POSTER"].includes(sub.status)) {
      return NextResponse.json(
        { error: "Attestation impossible : communication non acceptée ou retirée." },
        { status: 400 }
      );
    }

    const now = new Date();
    const heldPresentation = sub.sessionPresentations.find(
      (p) => p.session.isCompleted || new Date(p.session.endTime) <= now
    );
    if (!heldPresentation) {
      return NextResponse.json(
        {
          error:
            "Attestation de communication impossible avant que la session programmée n'ait eu lieu.",
        },
        { status: 400 }
      );
    }

    // Deduplication: 1 communication certificate per communication
    const existing = await prisma.generatedDocument.findFirst({
      where: {
        eventId: sub.eventId,
        type: "CERT_COMMUNICATION",
        submissionId: sub.id,
      },
    });
    if (existing) return NextResponse.json({ document: existing, alreadyIssued: true });

    const code = generateRandomVerifyCode();
    const qrCode = generateOpaqueQrCode("ATT");
    const issuedAt = new Date();
    const facultyName = sub.event.faculty?.name || sub.event.organizingEntityType;
    const signatoryName =
      sub.event.signatoryName || sub.event.faculty?.signatoryName || settings.defaultSignatoryName;
    const signatoryTitle =
      sub.event.signatoryTitle || sub.event.faculty?.signatoryTitle || settings.defaultSignatoryTitle;

    const pdfBuf = await generateCertificateA4LandscapePdf({
      republicHeader: settings.republicHeader,
      ministryHeader: settings.ministryHeader,
      universityName: settings.universityName,
      facultyName,
      facultyLogoPath: sub.event.faculty?.logoPath,
      certificateTitle: "Attestation de communication",
      recipientName: sub.submittingUser.name,
      roleLabel: `Auteur présentateur (${sub.presentationType === "POSTER" ? "Poster" : "Oral"})`,
      eventTitle: sub.event.title,
      eventTypeLabel: EVENT_TYPE_META[sub.event.type].labelFr,
      eventDates: `${new Date(sub.event.startDate).toLocaleDateString("fr-FR")} – ${new Date(
        sub.event.endDate
      ).toLocaleDateString("fr-FR")}`,
      venue: sub.event.venue,
      communicationTitle: sub.title,
      issuedAt,
      verificationCode: code,
      signatoryName,
      signatoryTitle,
      verifyUrl: `${appUrl}/verify/${qrCode}`,
    });

    const fileKey = `documents/${sub.eventId}/${code}.pdf`;
    await uploadBuffer(fileKey, pdfBuf, "application/pdf");

    const doc = await prisma.generatedDocument.create({
      data: {
        eventId: sub.eventId,
        type: "CERT_COMMUNICATION",
        targetName: sub.submittingUser.name,
        targetEmail: sub.submittingUser.email.toLowerCase(),
        verificationCode: code,
        qrCode,
        targetUserId: sub.submittingUserId,
        holderRole: "AUTHOR",
        qrLanguage: "fr",
        fileKey,
        submissionId: sub.id,
        sessionId: heldPresentation.sessionId,
        metadataJson: {
          communicationTitle: sub.title,
          submissionNumber: sub.number,
          facultyName,
          universityName: settings.universityName,
        },
      },
    });

    await recordAudit({
      actorId: auth.user.id,
      action: "CERTIFICATE_COMMUNICATION_ISSUED",
      entityType: "GeneratedDocument",
      entityId: doc.id,
      after: { verificationCode: code, submissionNumber: sub.number },
    });

    await notifyUserAndEmail({
      userId: sub.submittingUserId,
      email: sub.submittingUser.email,
      title: `Attestation disponible — ${sub.event.title}`,
      message: `Votre attestation de communication pour "${sub.title}" est disponible (N° ${code}).`,
      link: `/documents`,
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  }

  // 3. Evaluator certificate (ONLY after event ends, and ONLY if ALL active evaluations are submitted)
  if (d.certificateType === "CERT_EVALUATOR") {
    if (!d.committeeMemberId) {
      return NextResponse.json({ error: "committeeMemberId requis." }, { status: 400 });
    }
    const member = await prisma.committeeMember.findUnique({
      where: { id: d.committeeMemberId },
      include: {
        event: { include: { faculty: true } },
        assignments: { where: { isActive: true } },
      },
    });
    if (!member) return NextResponse.json({ error: "Membre introuvable." }, { status: 404 });

    const isSelf = member.userId === auth.user.id;
    if (!isSelf && !canExportEditions(auth.user, member.event)) {
      return forbiddenResponse();
    }

    if (!isEventEnded(member.event)) {
      return NextResponse.json(
        { error: "Aucune attestation ne peut être délivrée avant la fin de la manifestation." },
        { status: 400 }
      );
    }

    if (member.assignments.length === 0) {
      return NextResponse.json(
        { error: "Aucune évaluation active assignée à cet évaluateur." },
        { status: 400 }
      );
    }
    const incomplete = member.assignments.some((a) => !a.completedAt);
    if (incomplete) {
      return NextResponse.json(
        {
          error:
            "Attestation d'évaluateur refusée : toutes les évaluations assignées doivent être rendues.",
        },
        { status: 400 }
      );
    }

    // Deduplication: 1 evaluator certificate per person, event, and type
    const existing = await prisma.generatedDocument.findFirst({
      where: {
        eventId: member.eventId,
        type: "CERT_EVALUATOR",
        OR: [{ committeeMemberId: member.id }, { targetEmail: member.email.toLowerCase() }],
      },
    });
    if (existing) return NextResponse.json({ document: existing, alreadyIssued: true });

    const code = generateRandomVerifyCode();
    const qrCode = generateOpaqueQrCode("ATT");
    const issuedAt = new Date();
    const facultyName = member.event.faculty?.name || member.event.organizingEntityType;
    const signatoryName =
      member.event.signatoryName || member.event.faculty?.signatoryName || settings.defaultSignatoryName;
    const signatoryTitle =
      member.event.signatoryTitle || member.event.faculty?.signatoryTitle || settings.defaultSignatoryTitle;

    const pdfBuf = await generateCertificateA4LandscapePdf({
      republicHeader: settings.republicHeader,
      ministryHeader: settings.ministryHeader,
      universityName: settings.universityName,
      facultyName,
      facultyLogoPath: member.event.faculty?.logoPath,
      certificateTitle: "Attestation d'évaluateur scientifique",
      recipientName: member.name,
      roleLabel: `Membre du Comité Scientifique (${member.assignments.length} évaluation(s) rendue(s))`,
      eventTitle: member.event.title,
      eventTypeLabel: EVENT_TYPE_META[member.event.type].labelFr,
      eventDates: `${new Date(member.event.startDate).toLocaleDateString("fr-FR")} – ${new Date(
        member.event.endDate
      ).toLocaleDateString("fr-FR")}`,
      venue: member.event.venue,
      issuedAt,
      verificationCode: code,
      signatoryName,
      signatoryTitle,
      verifyUrl: `${appUrl}/verify/${qrCode}`,
    });

    const fileKey = `documents/${member.eventId}/${code}.pdf`;
    await uploadBuffer(fileKey, pdfBuf, "application/pdf");

    const doc = await prisma.generatedDocument.create({
      data: {
        eventId: member.eventId,
        type: "CERT_EVALUATOR",
        targetName: member.name,
        targetEmail: member.email.toLowerCase(),
        verificationCode: code,
        qrCode,
        targetUserId: member.userId,
        holderRole: "REVIEWER",
        qrLanguage: "fr",
        fileKey,
        committeeMemberId: member.id,
        metadataJson: { assignmentsCount: member.assignments.length, facultyName },
      },
    });

    await recordAudit({
      actorId: auth.user.id,
      action: "CERTIFICATE_EVALUATOR_ISSUED",
      entityType: "GeneratedDocument",
      entityId: doc.id,
      after: { verificationCode: code, committeeMemberId: member.id },
    });

    await notifyUserAndEmail({
      userId: member.userId,
      email: member.email,
      title: `Attestation disponible — ${member.event.title}`,
      message: `Votre attestation d'évaluateur scientifique est disponible (N° ${code}).`,
      link: `/documents`,
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  }

  // 4 & 5. Organizing committee & Volunteer certificates (ONLY after event ends)
  if (d.certificateType === "CERT_ORGANIZING" || d.certificateType === "CERT_VOLUNTEER") {
    if (!d.organizingMemberId) {
      return NextResponse.json({ error: "organizingMemberId requis." }, { status: 400 });
    }
    const orgMember = await prisma.organizingCommitteeMember.findUnique({
      where: { id: d.organizingMemberId },
      include: { event: { include: { faculty: true } } },
    });
    if (!orgMember) return NextResponse.json({ error: "Membre introuvable." }, { status: 404 });

    const isSelf = orgMember.userId === auth.user.id;
    if (!isSelf && !canExportEditions(auth.user, orgMember.event)) {
      return forbiddenResponse();
    }

    if (!isEventEnded(orgMember.event)) {
      return NextResponse.json(
        { error: "Aucune attestation ne peut être délivrée avant la fin de la manifestation." },
        { status: 400 }
      );
    }

    if (d.certificateType === "CERT_VOLUNTEER" && orgMember.role !== "VOLUNTEER") {
      return NextResponse.json(
        { error: "Ce membre n'est pas déclaré comme bénévole." },
        { status: 400 }
      );
    }

    // Deduplication: 1 certificate per person, event, and type
    const existing = await prisma.generatedDocument.findFirst({
      where: {
        eventId: orgMember.eventId,
        type: d.certificateType,
        OR: [{ organizingMemberId: orgMember.id }, { targetEmail: orgMember.email.toLowerCase() }],
      },
    });
    if (existing) return NextResponse.json({ document: existing, alreadyIssued: true });

    const code = generateRandomVerifyCode();
    const qrCode = generateOpaqueQrCode("ATT");
    const issuedAt = new Date();
    const facultyName = orgMember.event.faculty?.name || orgMember.event.organizingEntityType;
    const signatoryName =
      orgMember.event.signatoryName || orgMember.event.faculty?.signatoryName || settings.defaultSignatoryName;
    const signatoryTitle =
      orgMember.event.signatoryTitle || orgMember.event.faculty?.signatoryTitle || settings.defaultSignatoryTitle;

    const orgRoleLabels: Record<string, string> = {
      PRESIDENT: "Président du comité d'organisation",
      TREASURER: "Trésorier du comité d'organisation",
      LOGISTICS: "Responsable logistique — Comité d'organisation",
      COMMUNICATION: "Responsable communication — Comité d'organisation",
      VOLUNTEER: "Bénévole",
    };

    const pdfBuf = await generateCertificateA4LandscapePdf({
      republicHeader: settings.republicHeader,
      ministryHeader: settings.ministryHeader,
      universityName: settings.universityName,
      facultyName,
      facultyLogoPath: orgMember.event.faculty?.logoPath,
      certificateTitle:
        d.certificateType === "CERT_VOLUNTEER"
          ? "Attestation de bénévolat"
          : "Attestation de membre du comité d'organisation",
      recipientName: orgMember.name,
      roleLabel: orgRoleLabels[orgMember.role] || orgMember.role,
      eventTitle: orgMember.event.title,
      eventTypeLabel: EVENT_TYPE_META[orgMember.event.type].labelFr,
      eventDates: `${new Date(orgMember.event.startDate).toLocaleDateString("fr-FR")} – ${new Date(
        orgMember.event.endDate
      ).toLocaleDateString("fr-FR")}`,
      venue: orgMember.event.venue,
      issuedAt,
      verificationCode: code,
      signatoryName,
      signatoryTitle,
      verifyUrl: `${appUrl}/verify/${qrCode}`,
    });

    const fileKey = `documents/${orgMember.eventId}/${code}.pdf`;
    await uploadBuffer(fileKey, pdfBuf, "application/pdf");

    const doc = await prisma.generatedDocument.create({
      data: {
        eventId: orgMember.eventId,
        type: d.certificateType,
        targetName: orgMember.name,
        targetEmail: orgMember.email.toLowerCase(),
        verificationCode: code,
        qrCode,
        targetUserId: orgMember.userId,
        holderRole: d.certificateType === "CERT_VOLUNTEER" ? "VOLUNTEER" : "ORGANIZING_COMMITTEE",
        qrLanguage: "fr",
        fileKey,
        organizingMemberId: orgMember.id,
        metadataJson: { role: orgMember.role, facultyName },
      },
    });

    await recordAudit({
      actorId: auth.user.id,
      action: `CERTIFICATE_${d.certificateType}_ISSUED`,
      entityType: "GeneratedDocument",
      entityId: doc.id,
      after: { verificationCode: code, organizingMemberId: orgMember.id },
    });

    await notifyUserAndEmail({
      userId: orgMember.userId,
      email: orgMember.email,
      title: `Attestation disponible — ${orgMember.event.title}`,
      message: `Votre attestation est disponible (N° ${code}).`,
      link: `/documents`,
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  }

  return NextResponse.json({ error: "Type d'attestation non supporté." }, { status: 400 });
}
