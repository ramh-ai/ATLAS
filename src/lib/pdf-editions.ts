import fs from "fs/promises";
import path from "path";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { convertArabic } from "arabic-reshaper";
import bidiFactory from "bidi-js";

const bidi = bidiFactory();

const FONT_REGULAR_PATH = path.resolve(
  process.cwd(),
  "node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf"
);
const FONT_BOLD_PATH = path.resolve(
  process.cwd(),
  "node_modules/dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf"
);

let cachedRegularBytes: Buffer | null = null;
let cachedBoldBytes: Buffer | null = null;

async function loadUnicodeFonts(doc: PDFDocument): Promise<{ font: PDFFont; fontBold: PDFFont }> {
  try {
    doc.registerFontkit(fontkit);
    if (!cachedRegularBytes) cachedRegularBytes = await fs.readFile(FONT_REGULAR_PATH);
    if (!cachedBoldBytes) cachedBoldBytes = await fs.readFile(FONT_BOLD_PATH);
    const font = await doc.embedFont(cachedRegularBytes, { subset: true });
    const fontBold = await doc.embedFont(cachedBoldBytes, { subset: true });
    return { font, fontBold };
  } catch {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    return { font, fontBold };
  }
}

const HAS_ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/**
 * Shapes Arabic ligatures and applies Unicode Bidirectional reordering
 * while preserving French accented characters (UTF-8 / Unicode).
 */
export function shapeUnicodePdfText(text: string): string {
  const cleaned = text.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  if (!HAS_ARABIC_RE.test(cleaned)) {
    return cleaned;
  }
  const shaped = convertArabic(cleaned);
  const levels = bidi.getEmbeddingLevels(shaped, "ltr");
  return bidi.getReorderedString(shaped, levels);
}

function wrapTextByWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let cur = "";

  const measure = (s: string) => {
    try {
      return font.widthOfTextAtSize(shapeUnicodePdfText(s), fontSize);
    } catch {
      return s.length * fontSize * 0.55;
    }
  };

  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (measure(candidate) > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = candidate;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawSafeText(
  page: ReturnType<PDFDocument["addPage"]>,
  text: string,
  opts: {
    x: number;
    y: number;
    size: number;
    font: PDFFont;
    color: ReturnType<typeof rgb>;
    centerWidth?: number;
  }
) {
  const visual = shapeUnicodePdfText(text);
  let x = opts.x;
  if (opts.centerWidth) {
    try {
      const w = opts.font.widthOfTextAtSize(visual, opts.size);
      x = opts.x + Math.max(0, (opts.centerWidth - w) / 2);
    } catch {
      x = opts.x;
    }
  }
  try {
    page.drawText(visual, { x, y: opts.y, size: opts.size, font: opts.font, color: opts.color });
  } catch {
    const fallback = visual.replace(/[^\x20-\xFF]/g, "?");
    page.drawText(fallback, { x, y: opts.y, size: opts.size, font: opts.font, color: opts.color });
  }
}

export async function generateCertificateA4LandscapePdf(params: {
  republicHeader: string;
  ministryHeader: string;
  universityName: string;
  facultyName: string;
  facultyLogoPath?: string | null;
  certificateTitle: string;
  recipientName: string;
  roleLabel: string;
  eventTitle: string;
  eventTypeLabel: string;
  eventDates: string;
  venue: string;
  communicationTitle?: string | null;
  issuedAt: Date;
  verificationCode: string;
  signatoryName: string;
  signatoryTitle: string;
  verifyUrl: string;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([842, 595]); // A4 landscape
  const { font, fontBold } = await loadUnicodeFonts(doc);

  const green = rgb(0, 0.518, 0.239);
  const red = rgb(0.784, 0.145, 0.173);
  const dark = rgb(0.08, 0.11, 0.17);
  const muted = rgb(0.32, 0.37, 0.45);

  // Outer institutional frame
  page.drawRectangle({
    x: 22,
    y: 22,
    width: 798,
    height: 551,
    borderColor: green,
    borderWidth: 2.5,
  });
  page.drawRectangle({
    x: 30,
    y: 30,
    width: 782,
    height: 535,
    borderColor: red,
    borderWidth: 1,
  });

  // Faculty logo (configurable per faculty, embedded without distortion via scaleToFit)
  if (params.facultyLogoPath) {
    try {
      const resolvedLogo = path.isAbsolute(params.facultyLogoPath)
        ? params.facultyLogoPath
        : path.resolve(process.cwd(), params.facultyLogoPath);
      const logoBytes = await fs.readFile(resolvedLogo);
      const ext = path.extname(resolvedLogo).toLowerCase();
      const embeddedLogo =
        ext === ".jpg" || ext === ".jpeg"
          ? await doc.embedJpg(logoBytes)
          : await doc.embedPng(logoBytes);
      const dims = embeddedLogo.scaleToFit(76, 76);
      page.drawImage(embeddedLogo, {
        x: 52 + (76 - dims.width) / 2,
        y: 472 + (76 - dims.height) / 2,
        width: dims.width,
        height: dims.height,
      });
    } catch {
      // Logo file missing/unreadable — continue gracefully without crashing
    }
  }

  // Top Algerian University Header
  const headerX = 140;
  const headerWidth = 562;
  drawSafeText(page, params.republicHeader, {
    x: headerX,
    y: 536,
    size: 10.5,
    font: fontBold,
    color: dark,
    centerWidth: headerWidth,
  });
  drawSafeText(page, params.ministryHeader, {
    x: headerX,
    y: 520,
    size: 9.5,
    font,
    color: muted,
    centerWidth: headerWidth,
  });
  drawSafeText(page, params.universityName, {
    x: headerX,
    y: 503,
    size: 11,
    font: fontBold,
    color: green,
    centerWidth: headerWidth,
  });
  drawSafeText(page, params.facultyName, {
    x: headerX,
    y: 486,
    size: 10.5,
    font: fontBold,
    color: red,
    centerWidth: headerWidth,
  });

  page.drawLine({
    start: { x: 55, y: 466 },
    end: { x: 787, y: 466 },
    thickness: 1,
    color: rgb(0.84, 0.87, 0.9),
  });

  // Certificate Title
  drawSafeText(page, params.certificateTitle.toUpperCase(), {
    x: 55,
    y: 428,
    size: 21,
    font: fontBold,
    color: dark,
    centerWidth: 732,
  });

  // Recipient name (auto-scaled & wrapped for long French/Arabic names)
  drawSafeText(page, "Il est certifié que :", {
    x: 65,
    y: 392,
    size: 11.5,
    font,
    color: muted,
  });

  let nameSize = 20;
  const maxContentW = 700;
  let nameLines = wrapTextByWidth(params.recipientName, fontBold, nameSize, maxContentW);
  if (nameLines.length > 1) {
    nameSize = 16;
    nameLines = wrapTextByWidth(params.recipientName, fontBold, nameSize, maxContentW);
  }
  let y = 362;
  for (const line of nameLines.slice(0, 2)) {
    drawSafeText(page, line, { x: 65, y, size: nameSize, font: fontBold, color: green });
    y -= nameSize + 6;
  }

  // Role & Event details
  drawSafeText(page, `Qualité / Rôle : ${params.roleLabel}`, {
    x: 65,
    y,
    size: 11.5,
    font: fontBold,
    color: dark,
  });
  y -= 20;

  const eventHeaderLines = wrapTextByWidth(
    `a pris part à la manifestation (${params.eventTypeLabel}) : « ${params.eventTitle} »`,
    font,
    11.5,
    maxContentW
  );
  for (const line of eventHeaderLines.slice(0, 3)) {
    drawSafeText(page, line, { x: 65, y, size: 11.5, font, color: dark });
    y -= 16;
  }

  if (params.communicationTitle) {
    y -= 4;
    const commLines = wrapTextByWidth(
      `Communication présentée : « ${params.communicationTitle} »`,
      fontBold,
      11,
      maxContentW
    );
    for (const line of commLines.slice(0, 3)) {
      drawSafeText(page, line, { x: 65, y, size: 11, font: fontBold, color: red });
      y -= 15;
    }
  }

  y -= 4;
  const dateVenueLines = wrapTextByWidth(
    `Dates : ${params.eventDates}   •   Lieu : ${params.venue}`,
    font,
    10.5,
    maxContentW
  );
  for (const line of dateVenueLines.slice(0, 2)) {
    drawSafeText(page, line, { x: 65, y, size: 10.5, font, color: muted });
    y -= 14;
  }

  // Bottom block: QR code (bottom-left), Issue date & Unique number (bottom-center), Signatory (bottom-right)
  const qrPng = await QRCode.toBuffer(params.verifyUrl, { width: 140, margin: 1 });
  const qrImage = await doc.embedPng(qrPng);
  page.drawImage(qrImage, { x: 58, y: 52, width: 92, height: 92 });

  const issuedStr = params.issuedAt.toLocaleDateString("fr-FR");
  drawSafeText(page, `Délivrée le : ${issuedStr}`, {
    x: 165,
    y: 112,
    size: 10,
    font,
    color: dark,
  });
  drawSafeText(page, `N° unique : ${params.verificationCode}`, {
    x: 165,
    y: 95,
    size: 9.5,
    font: fontBold,
    color: green,
  });
  drawSafeText(page, `Vérification publique : /verify/${params.verificationCode}`, {
    x: 165,
    y: 78,
    size: 8.2,
    font,
    color: muted,
  });

  // Signatory block (bottom-right)
  drawSafeText(page, params.signatoryTitle, {
    x: 525,
    y: 122,
    size: 10,
    font: fontBold,
    color: dark,
    centerWidth: 255,
  });
  drawSafeText(page, params.signatoryName, {
    x: 525,
    y: 106,
    size: 10.5,
    font: fontBold,
    color: green,
    centerWidth: 255,
  });
  page.drawLine({
    start: { x: 565, y: 66 },
    end: { x: 740, y: 66 },
    thickness: 0.75,
    color: muted,
  });
  drawSafeText(page, "Signature & Cachet officiel", {
    x: 525,
    y: 52,
    size: 8,
    font,
    color: muted,
    centerWidth: 255,
  });

  return Buffer.from(await doc.save());
}

function sanitizeAscii(text: string): string {
  return text
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\xFF]/g, " ");
}

function wrapText(text: string, maxChars = 84): string[] {
  const words = sanitizeAscii(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars) {
      if (cur.trim()) lines.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

export async function generateProgrammePdf(params: {
  eventTitle: string;
  eventDates: string;
  venue: string;
  sessions: Array<{
    title: string;
    type: string;
    startTime: Date;
    endTime: Date;
    roomCode: string | null;
    visioUrl: string | null;
    chairName: string | null;
    items: Array<{ label: string; speaker: string; mode: string }>;
  }>;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const { font, fontBold } = await loadUnicodeFonts(doc);

  let page = doc.addPage([595, 842]);
  drawSafeText(page, "PROGRAMME SCIENTIFIQUE OFFICIEL", {
    x: 45,
    y: 790,
    size: 13,
    font: fontBold,
    color: rgb(0, 0.518, 0.239),
  });
  drawSafeText(page, params.eventTitle.slice(0, 78), {
    x: 45,
    y: 768,
    size: 12.5,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  drawSafeText(page, `${params.eventDates} | ${params.venue}`.slice(0, 86), {
    x: 45,
    y: 750,
    size: 9.5,
    font,
    color: rgb(0.35, 0.4, 0.48),
  });

  let y = 720;
  for (const s of params.sessions) {
    if (y < 140) {
      page = doc.addPage([595, 842]);
      y = 785;
    }
    const timeStr = `${s.startTime.toLocaleDateString("fr-FR")} ${s.startTime.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} - ${s.endTime.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
    drawSafeText(page, `[${s.type}] ${s.title}`.slice(0, 82), {
      x: 45,
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 15;
    drawSafeText(
      page,
      `${timeStr}${s.roomCode ? ` | Salle : ${s.roomCode}` : ""}${s.chairName ? ` | Présidence : ${s.chairName}` : ""}`.slice(0, 90),
      { x: 45, y, size: 9, font, color: rgb(0, 0.4, 0.18) }
    );
    y -= 14;

    for (const item of s.items) {
      if (y < 90) {
        page = doc.addPage([595, 842]);
        y = 785;
      }
      drawSafeText(page, `  - ${item.label} (${item.mode})`.slice(0, 90), {
        x: 52,
        y,
        size: 9.5,
        font: fontBold,
        color: rgb(0.15, 0.2, 0.28),
      });
      y -= 12;
      if (item.speaker) {
        drawSafeText(page, `    ${item.speaker}`.slice(0, 88), {
          x: 58,
          y,
          size: 8.5,
          font,
          color: rgb(0.35, 0.4, 0.48),
        });
        y -= 12;
      }
    }
    y -= 10;
  }

  return Buffer.from(await doc.save());
}

export async function generateAbstractBookPdf(params: {
  eventTitle: string;
  eventDates: string;
  venue: string;
  sessions: Array<{
    title: string;
    papers: Array<{
      number: string;
      title: string;
      authors: string;
      abstract: string;
      keywords: string;
    }>;
  }>;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const { font, fontBold } = await loadUnicodeFonts(doc);

  let page = doc.addPage([595, 842]);
  drawSafeText(page, "LIVRE DES RÉSUMÉS (HORS COMMUNICATIONS RETIRÉES)", {
    x: 45,
    y: 790,
    size: 13,
    font: fontBold,
    color: rgb(0, 0.518, 0.239),
  });
  drawSafeText(page, params.eventTitle.slice(0, 74), {
    x: 45,
    y: 768,
    size: 12.5,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  drawSafeText(page, `Sommaire par session - ${params.eventDates}`.slice(0, 86), {
    x: 45,
    y: 748,
    size: 10,
    font,
    color: rgb(0.35, 0.4, 0.48),
  });

  let y = 715;
  for (const s of params.sessions) {
    if (y < 120) {
      page = doc.addPage([595, 842]);
      y = 785;
    }
    drawSafeText(page, `Session : ${s.title}`.slice(0, 84), {
      x: 45,
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.784, 0.145, 0.173),
    });
    y -= 16;

    for (const p of s.papers) {
      if (y < 120) {
        page = doc.addPage([595, 842]);
        y = 785;
      }
      drawSafeText(page, `[${p.number}] ${p.title}`.slice(0, 86), {
        x: 52,
        y,
        size: 10,
        font: fontBold,
        color: rgb(0.06, 0.09, 0.16),
      });
      y -= 13;
      drawSafeText(page, `Auteurs : ${p.authors}`.slice(0, 86), {
        x: 52,
        y,
        size: 9,
        font,
        color: rgb(0, 0.4, 0.18),
      });
      y -= 13;
      for (const line of wrapText(p.abstract, 84)) {
        if (y < 80) {
          page = doc.addPage([595, 842]);
          y = 785;
        }
        drawSafeText(page, line, { x: 52, y, size: 8.8, font, color: rgb(0.25, 0.3, 0.38) });
        y -= 12;
      }
      y -= 10;
    }
    y -= 8;
  }

  return Buffer.from(await doc.save());
}

export async function generateParticipantsListPdf(params: {
  eventTitle: string;
  includePayments: boolean;
  registrations: Array<{
    fullName: string;
    affiliation: string;
    category: string;
    attendanceMode: string;
    paymentStatus: string;
    checkedInAt: Date | null;
  }>;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const { font, fontBold } = await loadUnicodeFonts(doc);

  let page = doc.addPage([595, 842]);
  drawSafeText(page, "LISTE DES PARTICIPANTS PAR CATÉGORIE", {
    x: 45,
    y: 790,
    size: 13,
    font: fontBold,
    color: rgb(0, 0.518, 0.239),
  });
  drawSafeText(page, params.eventTitle.slice(0, 74), {
    x: 45,
    y: 770,
    size: 11,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  let y = 738;
  for (const r of params.registrations) {
    if (y < 70) {
      page = doc.addPage([595, 842]);
      y = 785;
    }
    const statusText = params.includePayments ? ` | Paiement: ${r.paymentStatus}` : "";
    const presenceText = r.checkedInAt ? " | PRÉSENT" : " | Absent";
    const line = `${r.fullName} (${r.affiliation}) - ${r.category} [${r.attendanceMode}]${statusText}${presenceText}`;
    drawSafeText(page, line.slice(0, 92), {
      x: 45,
      y,
      size: 9,
      font,
      color: rgb(0.12, 0.16, 0.24),
    });
    y -= 15;
  }

  return Buffer.from(await doc.save());
}

export async function generateAttendanceSheetPdf(params: {
  eventTitle: string;
  sessionTitle: string;
  sessionTime: string;
  roomCode: string | null;
  attendees: Array<{ name: string; affiliation: string; role: string; present: boolean }>;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const { font, fontBold } = await loadUnicodeFonts(doc);

  let page = doc.addPage([595, 842]);
  drawSafeText(page, "FEUILLE D'ÉMARGEMENT DE SESSION", {
    x: 45,
    y: 790,
    size: 13,
    font: fontBold,
    color: rgb(0.784, 0.145, 0.173),
  });
  drawSafeText(page, params.eventTitle.slice(0, 76), {
    x: 45,
    y: 770,
    size: 11,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  drawSafeText(
    page,
    `Session : ${params.sessionTitle} (${params.sessionTime})${params.roomCode ? ` - ${params.roomCode}` : ""}`.slice(0, 88),
    { x: 45, y: 752, size: 9.5, font, color: rgb(0.25, 0.3, 0.38) }
  );

  let y = 715;
  drawSafeText(page, "Nom & Affiliation", { x: 45, y, size: 9.5, font: fontBold, color: rgb(0, 0, 0) });
  drawSafeText(page, "Qualité", { x: 330, y, size: 9.5, font: fontBold, color: rgb(0, 0, 0) });
  drawSafeText(page, "Pointage / Émargement", { x: 430, y, size: 9.5, font: fontBold, color: rgb(0, 0, 0) });
  y -= 18;

  for (const a of params.attendees) {
    if (y < 70) {
      page = doc.addPage([595, 842]);
      y = 785;
    }
    drawSafeText(page, `${a.name} (${a.affiliation})`.slice(0, 52), {
      x: 45,
      y,
      size: 9,
      font,
      color: rgb(0.15, 0.2, 0.28),
    });
    drawSafeText(page, a.role.slice(0, 18), {
      x: 330,
      y,
      size: 9,
      font,
      color: rgb(0.25, 0.3, 0.38),
    });
    drawSafeText(page, a.present ? "[X] Pointé présent" : "[ ] ______________", {
      x: 430,
      y,
      size: 9,
      font,
      color: a.present ? rgb(0, 0.518, 0.239) : rgb(0.35, 0.4, 0.48),
    });
    y -= 20;
  }

  return Buffer.from(await doc.save());
}

/**
 * Legacy wrapper kept for backward compatibility.
 */
export async function generateTypedCertificatePdf(params: {
  certificateTitle: string;
  bodyStatement: string;
  eventTitle: string;
  eventDates: string;
  venue: string;
  recipientName: string;
  affiliation: string;
  verificationCode: string;
  verifyUrl: string;
}): Promise<Buffer> {
  return generateCertificateA4LandscapePdf({
    republicHeader: "République Algérienne Démocratique et Populaire",
    ministryHeader: "Ministère de l'Enseignement Supérieur et de la Recherche Scientifique",
    universityName: "Université Badji Mokhtar – Annaba",
    facultyName: params.affiliation,
    facultyLogoPath: "public/logo-ubma-wide.png",
    certificateTitle: params.certificateTitle,
    recipientName: params.recipientName,
    roleLabel: params.bodyStatement,
    eventTitle: params.eventTitle,
    eventTypeLabel: "Manifestation scientifique",
    eventDates: params.eventDates,
    venue: params.venue,
    issuedAt: new Date(),
    verificationCode: params.verificationCode,
    signatoryName: "La Direction Scientifique",
    signatoryTitle: "Président du Comité",
    verifyUrl: params.verifyUrl,
  });
}
