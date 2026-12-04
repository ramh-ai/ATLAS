import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { canReadRegistrations, forbiddenResponse } from "@/lib/rbac";
import { getSignedDownloadUrl } from "@/lib/storage";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  const { id } = await context.params;

  const doc = await prisma.generatedDocument.findUnique({
    where: { id },
    include: { registration: true },
  });

  if (!doc) {
    return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  }

  // Server-side authorization: owner of registration, or privileged staff (A2/A3/N1-N4)
  const isOwner =
    user &&
    (doc.registration?.userId === user.id ||
      doc.targetEmail?.toLowerCase() === user.email.toLowerCase());
  const isStaff = user && canReadRegistrations(user.globalRole) && user.globalRole !== "A1";

  // Allow public download of RECEIPT/BADGE right after anonymous registration if ?code=verificationCode matches
  const codeParam = req.nextUrl.searchParams.get("code");
  const hasVerificationMatch = codeParam && codeParam === doc.verificationCode;

  if (!isOwner && !isStaff && !hasVerificationMatch) {
    return forbiddenResponse("Accès non autorisé à ce document.");
  }

  const downloadName = `${doc.type.toLowerCase()}-${doc.verificationCode}.pdf`;
  const signedUrl = await getSignedDownloadUrl(doc.fileKey, downloadName, 300);

  return NextResponse.redirect(new URL(signedUrl, req.nextUrl.origin));
}
