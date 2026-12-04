import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prisma } from "@/lib/prisma";
import { canManageEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { uploadBuffer } from "@/lib/storage";
import { recordAudit } from "@/lib/audit";

function safeAscii(t: string) {
  return t.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\xFF]/g, " ");
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      submissions: {
        where: { status: "ACCEPTED" },
        orderBy: { number: "asc" },
        include: { theme: true },
      },
      registrations: true,
    },
  });

  if (!event) return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  if (!canManageEvent(auth.user, event)) return forbiddenResponse();

  const body = await req.json();
  const action = body.action as string;

  if (action === "assign_room") {
    const roomCode = String(body.roomCode || "");
    const updated = await prisma.event.update({
      where: { id: event.id },
      data: { roomCode },
    });
    return NextResponse.json({ event: updated, message: `Salle R13 ${roomCode} réservée.` });
  }

  if (action === "build_programme") {
    const slots = [
      { time: "08:30 – 09:30", title: "Accueil & pointage des badges (ATS)" },
      { time: "09:30 – 10:15", title: `Ouverture officielle — ${event.title}` },
      ...event.submissions.map((s, idx) => {
        const hour = 10 + Math.floor(idx / 2);
        const min = idx % 2 === 0 ? "30" : "00";
        const authors = Array.isArray(s.authorsJson)
          ? (s.authorsJson as Array<{ name: string; affiliation: string }>)
              .map((a) => `${a.name} (${a.affiliation})`)
              .join(", ")
          : "";
        return {
          time: `${String(hour).padStart(2, "0")}:${min}`,
          title: `[${s.number}] ${s.title}`,
          speaker: `${s.theme.title}${authors ? ` — ${authors}` : ""}`,
        };
      }),
    ];

    const updated = await prisma.event.update({
      where: { id: event.id },
      data: { programmeJson: slots },
    });
    revalidatePath(`/events/${event.slug}`);
    return NextResponse.json({ event: updated, slotsCount: slots.length });
  }

  if (action === "generate_proceedings") {
    const doc = await PDFDocument.create();
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    let page = doc.addPage([595, 842]);
    page.drawText("ACTES DE LA MANIFESTATION (PROCEEDINGS)", {
      x: 50,
      y: 780,
      size: 14,
      font: fontBold,
      color: rgb(0.11, 0.24, 0.62),
    });
    page.drawText(safeAscii(event.title).slice(0, 70), {
      x: 50,
      y: 752,
      size: 12,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });

    let y = 700;
    for (const s of event.submissions) {
      if (y < 120) {
        page = doc.addPage([595, 842]);
        y = 780;
      }
      const authors = Array.isArray(s.authorsJson)
        ? (s.authorsJson as Array<{ name: string; affiliation: string }>)
            .map((a) => `${a.name} (${a.affiliation})`)
            .join(", ")
        : "";
      page.drawText(safeAscii(`${s.number} - ${s.title}`).slice(0, 78), {
        x: 50,
        y,
        size: 10.5,
        font: fontBold,
      });
      y -= 16;
      page.drawText(safeAscii(`Auteurs : ${authors}`).slice(0, 84), { x: 50, y, size: 9, font });
      y -= 14;
      page.drawText(safeAscii(s.abstract).slice(0, 92) + "...", { x: 50, y, size: 8.5, font });
      y -= 26;
    }

    const bytes = Buffer.from(await doc.save());
    const code = `PROC-${event.slug.toUpperCase().slice(0, 8)}-${Date.now().toString().slice(-4)}`;
    const fileKey = `documents/${event.id}/${code}.pdf`;
    await uploadBuffer(fileKey, bytes, "application/pdf");

    const genDoc = await prisma.generatedDocument.create({
      data: {
        eventId: event.id,
        type: "PROCEEDINGS",
        targetName: event.title,
        verificationCode: code,
        fileKey,
      },
    });
    return NextResponse.json({ document: genDoc });
  }

  if (action === "archive_bib") {
    const ref = `BIB-DZ-${event.slug.toUpperCase()}-${Date.now().toString().slice(-4)}`;
    const updated = await prisma.event.update({
      where: { id: event.id },
      data: { bibArchivedAt: new Date(), bibArchiveRef: ref },
    });
    await recordAudit({
      actorId: auth.user.id,
      action: "PO02_BIB_ARCHIVED",
      entityType: "Event",
      entityId: event.id,
      metadata: { ref },
    });
    return NextResponse.json({ event: updated, ref });
  }

  if (action === "index_asjp") {
    const ref = `ASJP-CERIST-${Date.now().toString().slice(-6)}`;
    const updated = await prisma.event.update({
      where: { id: event.id },
      data: { asjpIndexedAt: new Date(), asjpIndexRef: ref },
    });
    await recordAudit({
      actorId: auth.user.id,
      action: "PO03_ASJP_INDEXED",
      entityType: "Event",
      entityId: event.id,
      metadata: { ref },
    });
    return NextResponse.json({ event: updated, ref });
  }

  if (action === "generate_final_report") {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    const paidCount = event.registrations.filter((r) => r.paymentStatus === "PAID").length;
    const presentCount = event.registrations.filter((r) => r.checkedInAt !== null).length;

    page.drawText("RAPPORT FINAL DE MANIFESTATION SCIENTIFIQUE (PO-04)", {
      x: 50,
      y: 780,
      size: 13,
      font: fontBold,
      color: rgb(0.11, 0.24, 0.62),
    });
    const lines = [
      `Intitule : ${event.title}`,
      `Code budgetaire : ${event.budgetCode || "N/A"}`,
      `Budget alloue : ${event.allocatedBudget ?? event.estimatedBudget} DZD`,
      `Communications retenues : ${event.submissions.length}`,
      `Inscrits totaux : ${event.registrations.length} (Payes : ${paidCount}, Presents : ${presentCount})`,
      `Archivage BIB : ${event.bibArchiveRef || "Non archive"}`,
      `Indexation ASJP : ${event.asjpIndexRef || "Non indexe"}`,
    ];
    let y = 730;
    for (const l of lines) {
      page.drawText(safeAscii(l).slice(0, 82), { x: 50, y, size: 11, font });
      y -= 24;
    }

    const bytes = Buffer.from(await doc.save());
    const code = `RPT-${event.slug.toUpperCase().slice(0, 8)}-${Date.now().toString().slice(-4)}`;
    const fileKey = `documents/${event.id}/${code}.pdf`;
    await uploadBuffer(fileKey, bytes, "application/pdf");

    const genDoc = await prisma.generatedDocument.create({
      data: {
        eventId: event.id,
        type: "FINAL_REPORT",
        targetName: event.title,
        verificationCode: code,
        fileKey,
      },
    });
    return NextResponse.json({ document: genDoc });
  }

  return NextResponse.json({ error: "Action bonus inconnue." }, { status: 400 });
}
