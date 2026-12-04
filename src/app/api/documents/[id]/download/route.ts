import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { canManageEvent, canReadRegistrations, forbiddenResponse } from "@/lib/rbac";
import { getSignedDownloadUrl } from "@/lib/storage";

const CERTIFICATE_TYPES = new Set([
  "CERTIFICATE",
  "CERT_PARTICIPATION",
  "CERT_COMMUNICATION",
  "CERT_EVALUATOR",
  "CERT_ORGANIZING",
  "CERT_VOLUNTEER",
]);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  const { id } = await context.params;

  const doc = await prisma.generatedDocument.findUnique({
    where: { id },
    include: {
      event: { select: { id: true, organizerId: true, facultyId: true, departmentId: true, laboratoryId: true } },
      registration: { select: { userId: true } },
      submission: { select: { submittingUserId: true } },
    },
  });

  if (!doc) {
    return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  }

  const isCertificate = CERTIFICATE_TYPES.has(doc.type);

  if (isCertificate) {
    if (!user) {
      return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    }

    let isBeneficiary =
      doc.registration?.userId === user.id ||
      doc.submission?.submittingUserId === user.id ||
      Boolean(doc.targetEmail && doc.targetEmail.toLowerCase() === user.email.toLowerCase());

    if (!isBeneficiary && doc.committeeMemberId) {
      const cm = await prisma.committeeMember.findUnique({
        where: { id: doc.committeeMemberId },
        select: { userId: true },
      });
      if (cm?.userId === user.id) isBeneficiary = true;
    }

    if (!isBeneficiary && doc.organizingMemberId) {
      const om = await prisma.organizingCommitteeMember.findUnique({
        where: { id: doc.organizingMemberId },
        select: { userId: true },
      });
      if (om?.userId === user.id) isBeneficiary = true;
    }

    const isAuthorizedOrganizer = canManageEvent(user, doc.event);

    if (!isBeneficiary && !isAuthorizedOrganizer) {
      return forbiddenResponse(
        "Téléchargement réservé au bénéficiaire et aux organisateurs autorisés."
      );
    }
  } else {
    const isOwner =
      user &&
      (doc.registration?.userId === user.id ||
        doc.targetEmail?.toLowerCase() === user.email.toLowerCase());
    const isStaff = user && canReadRegistrations(user.globalRole) && user.globalRole !== "A1";
    const codeParam = req.nextUrl.searchParams.get("code");
    const hasVerificationMatch = codeParam && codeParam === doc.verificationCode;

    if (!isOwner && !isStaff && !hasVerificationMatch) {
      return forbiddenResponse("Accès non autorisé à ce document.");
    }
  }

  const downloadName = `${doc.type.toLowerCase()}-${doc.verificationCode}.pdf`;
  const signedUrl = await getSignedDownloadUrl(doc.fileKey, downloadName, 300);

  return NextResponse.redirect(new URL(signedUrl, req.nextUrl.origin));
}
