import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canSubmitOrReview, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { uploadBuffer } from "@/lib/storage";
import { generateSampleManuscriptPdf } from "@/lib/pdf";
import { countWords, toAnonymizedReviewsForAuthor } from "@/lib/double-blind";
import { notifyUserAndEmail } from "@/lib/email";
import { recordAudit } from "@/lib/audit";
import { getSystemSettings } from "@/lib/settings";

const authorSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().optional().or(z.literal("")),
  affiliation: z.string().min(2),
  isCorresponding: z.boolean().optional().default(false),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const submissions = await prisma.submission.findMany({
    where: { submittingUserId: auth.user.id },
    orderBy: { createdAt: "desc" },
    include: {
      event: { select: { id: true, slug: true, title: true, submissionDeadline: true, callOpen: true } },
      theme: { select: { id: true, title: true } },
      reviews: {
        orderBy: { submittedAt: "asc" },
        select: {
          id: true,
          criteriaScoresJson: true,
          overallScore: true,
          recommendation: true,
          authorComment: true,
          submittedAt: true,
        },
      },
      assignments: {
        where: { isActive: true },
        select: { id: true, assignedAt: true, dueDate: true, completedAt: true },
      },
    },
  });

  // Strictly strip reviewer identities and confidential comments
  const safeSubmissions = submissions.map((s) => ({
    id: s.id,
    eventId: s.eventId,
    event: s.event,
    theme: s.theme,
    number: s.number,
    title: s.title,
    abstract: s.abstract,
    keywords: s.keywords,
    presentationType: s.presentationType,
    language: s.language,
    authorsJson: s.authorsJson,
    fileName: s.fileName,
    fileSizeBytes: s.fileSizeBytes,
    version: s.version,
    parentSubmissionId: s.parentSubmissionId,
    status: s.status,
    decisionAt: s.decisionAt,
    decisionComment: s.decisionComment,
    withdrawnReason: s.withdrawnReason,
    createdAt: s.createdAt,
    reviewsCount: s.reviews.length,
    assignedCount: s.assignments.length,
    anonymizedReviews: toAnonymizedReviewsForAuthor(s.reviews),
  }));

  return NextResponse.json({ submissions: safeSubmissions });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (!canSubmitOrReview(auth.user.globalRole)) {
    return forbiddenResponse("Le profil ATS (A3) ne peut pas déposer de communication scientifique.");
  }

  try {
    const settings = await getSystemSettings();
    const contentType = req.headers.get("content-type") || "";
    let eventId = "";
    let themeId = "";
    let title = "";
    let abstract = "";
    let keywords = "";
    let presentationType: "ORAL" | "POSTER" = "ORAL";
    let language: "FR" | "EN" | "AR" = "FR";
    let authorsRaw: unknown = [];
    let parentSubmissionId: string | null = null;
    let fileBuffer: Buffer | null = null;
    let fileName = "manuscrit.pdf";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      eventId = String(formData.get("eventId") || "");
      themeId = String(formData.get("themeId") || "");
      title = String(formData.get("title") || "");
      abstract = String(formData.get("abstract") || "");
      keywords = String(formData.get("keywords") || "");
      const pType = String(formData.get("presentationType") || "ORAL");
      presentationType = pType === "POSTER" ? "POSTER" : "ORAL";
      const lang = String(formData.get("language") || "FR");
      language = lang === "EN" || lang === "AR" ? lang : "FR";
      parentSubmissionId = formData.get("parentSubmissionId")
        ? String(formData.get("parentSubmissionId"))
        : null;
      const authorsStr = String(formData.get("authorsJson") || "[]");
      authorsRaw = JSON.parse(authorsStr);
      const uploaded = formData.get("file");
      if (uploaded && uploaded instanceof File && uploaded.size > 0) {
        if (!uploaded.name.toLowerCase().endsWith(".pdf")) {
          return NextResponse.json(
            { error: "Seuls les fichiers PDF sont acceptés." },
            { status: 400 }
          );
        }
        const maxBytes = settings.maxPdfSizeMb * 1024 * 1024;
        if (uploaded.size > maxBytes) {
          return NextResponse.json(
            { error: `RG-05 : Le fichier PDF dépasse la taille maximale autorisée (${settings.maxPdfSizeMb} Mo).` },
            { status: 400 }
          );
        }
        fileName = uploaded.name;
        fileBuffer = Buffer.from(await uploaded.arrayBuffer());
      }
    } else {
      const body = await req.json();
      eventId = body.eventId || "";
      themeId = body.themeId || "";
      title = body.title || "";
      abstract = body.abstract || "";
      keywords = body.keywords || "";
      presentationType = body.presentationType === "POSTER" ? "POSTER" : "ORAL";
      language = body.language === "EN" || body.language === "AR" ? body.language : "FR";
      authorsRaw = body.authorsJson || body.authors || [];
      parentSubmissionId = body.parentSubmissionId || null;
      if (body.fileBase64) {
        fileBuffer = Buffer.from(body.fileBase64, "base64");
        fileName = body.fileName || "manuscrit.pdf";
        const maxBytes = settings.maxPdfSizeMb * 1024 * 1024;
        if (fileBuffer.byteLength > maxBytes) {
          return NextResponse.json(
            { error: `RG-05 : Le fichier PDF dépasse la taille maximale autorisée (${settings.maxPdfSizeMb} Mo).` },
            { status: 400 }
          );
        }
      }
    }

    if (!eventId || !themeId || title.trim().length < 5 || abstract.trim().length < 20) {
      return NextResponse.json(
        { error: "Champs requis : manifestation, thème, titre (min. 5 car.) et résumé (min. 20 car.)." },
        { status: 400 }
      );
    }

    // RG-05: Abstract word limit (300 words max)
    const abstractWords = countWords(abstract);
    if (abstractWords > settings.maxAbstractWords) {
      return NextResponse.json(
        {
          error: `RG-05 : Le résumé contient ${abstractWords} mots (maximum autorisé : ${settings.maxAbstractWords} mots).`,
        },
        { status: 400 }
      );
    }

    const parsedAuthors = z.array(authorSchema).min(1).safeParse(authorsRaw);
    if (!parsedAuthors.success) {
      return NextResponse.json(
        { error: "Au moins un auteur avec son affiliation est requis." },
        { status: 400 }
      );
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: { organizer: { select: { id: true, email: true } } },
    });
    if (!event || event.status !== "PUBLISHED") {
      return NextResponse.json({ error: "Manifestation non publiée." }, { status: 404 });
    }
    if (!event.callOpen) {
      return NextResponse.json(
        { error: "L'appel à communications pour cette manifestation est clôturé." },
        { status: 400 }
      );
    }
    if (event.submissionDeadline && new Date() > new Date(event.submissionDeadline)) {
      return NextResponse.json(
        { error: "RG-05 : La date limite de soumission est dépassée. Les dépôts sont refusés." },
        { status: 400 }
      );
    }

    const theme = await prisma.theme.findFirst({ where: { id: themeId, eventId: event.id } });
    if (!theme) {
      return NextResponse.json({ error: "Thème invalide pour cette manifestation." }, { status: 400 });
    }

    let version = 1;
    let parentSub = null;
    if (parentSubmissionId) {
      parentSub = await prisma.submission.findFirst({
        where: { id: parentSubmissionId, submittingUserId: auth.user.id, eventId: event.id },
      });
      if (!parentSub) {
        return NextResponse.json({ error: "Soumission d'origine introuvable." }, { status: 404 });
      }
      version = parentSub.version + 1;
    } else {
      // RG-05: Max 3 submissions per principal author per event
      const authorExistingCount = await prisma.submission.count({
        where: {
          eventId: event.id,
          submittingUserId: auth.user.id,
          parentSubmissionId: null,
        },
      });
      if (authorExistingCount >= settings.maxSubmissionsPerAuthor) {
        return NextResponse.json(
          {
            error: `RG-05 : Limite maximale de ${settings.maxSubmissionsPerAuthor} soumissions par auteur principal atteinte pour cette manifestation (4e soumission refusée).`,
            rule: "RG-05",
          },
          { status: 400 }
        );
      }
    }

    const count = await prisma.submission.count();
    const number = parentSub
      ? `${parentSub.number.replace(/-V\d+$/, "")}-V${version}`
      : `SUB-2026-${String(count + 1).padStart(3, "0")}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

    if (!fileBuffer) {
      fileBuffer = await generateSampleManuscriptPdf({
        number,
        title: title.trim(),
        abstract: abstract.trim(),
      });
    }

    const fileKey = `submissions/${event.id}/${number}.pdf`;
    await uploadBuffer(fileKey, fileBuffer, "application/pdf");

    const submission = await prisma.submission.create({
      data: {
        eventId: event.id,
        themeId: theme.id,
        number,
        title: title.trim(),
        abstract: abstract.trim(),
        keywords: keywords.trim() || "Recherche scientifique",
        presentationType,
        language,
        authorsJson: parsedAuthors.data,
        submittingUserId: auth.user.id,
        fileKey,
        fileName,
        fileSizeBytes: fileBuffer.byteLength,
        version,
        parentSubmissionId: parentSub?.id ?? null,
        status: "SUBMITTED",
      },
      include: {
        theme: { select: { title: true } },
        event: { select: { title: true, slug: true } },
      },
    });

    await recordAudit({
      actorId: auth.user.id,
      action: parentSub ? "SUBMISSION_REVISION_UPLOADED" : "SUBMISSION_CREATED",
      entityType: "Submission",
      entityId: submission.id,
      after: { number: submission.number, presentationType, language, version },
      metadata: { number: submission.number, eventId: event.id, version },
    });

    // Notify author AND organizer (M5)
    await Promise.all([
      notifyUserAndEmail({
        userId: auth.user.id,
        email: auth.user.email,
        title: `Accusé de réception [${submission.number}] — ${event.title}`,
        message: `Votre communication "${submission.title}" (${presentationType}, ${language}) a bien été enregistrée sous le numéro ${submission.number} (version ${version}).`,
        link: `/submissions`,
      }),
      notifyUserAndEmail({
        userId: event.organizer.id,
        email: event.organizer.email,
        title: `Nouvelle soumission reçue [${submission.number}] — ${event.title}`,
        message: `Une nouvelle communication (${submission.number} — "${submission.title}") a été déposée.`,
        link: `/admin/events/${event.id}/submissions`,
      }),
    ]);

    return NextResponse.json({ submission }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/submissions]", err);
    return NextResponse.json({ error: "Erreur lors du dépôt de la communication." }, { status: 500 });
  }
}
