import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

function sanitizeAscii(text: string): string {
  // Standard Helvetica in pdf-lib only supports WinAnsi; normalize common accents cleanly
  return text
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\xFF]/g, " ");
}

export async function generateSampleManuscriptPdf(params: {
  number: string;
  title: string;
  abstract: string;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  page.drawText(sanitizeAscii(`MANUSCRIT ANONYME - ${params.number}`), {
    x: 50,
    y: 780,
    size: 11,
    font: fontBold,
    color: rgb(0, 0.518, 0.239),
  });

  page.drawText(sanitizeAscii(params.title).slice(0, 85), {
    x: 50,
    y: 745,
    size: 16,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText("Resume / Abstract", {
    x: 50,
    y: 705,
    size: 12,
    font: fontBold,
    color: rgb(0.1, 0.15, 0.25),
  });

  const words = sanitizeAscii(params.abstract).split(/\s+/);
  let line = "";
  let y = 685;
  for (const w of words) {
    if ((line + " " + w).length > 82) {
      page.drawText(line.trim(), { x: 50, y, size: 10.5, font, color: rgb(0.2, 0.25, 0.33) });
      line = w;
      y -= 16;
      if (y < 100) break;
    } else {
      line += " " + w;
    }
  }
  if (line.trim() && y >= 100) {
    page.drawText(line.trim(), { x: 50, y, size: 10.5, font, color: rgb(0.2, 0.25, 0.33) });
  }

  page.drawText("Document prepare pour evaluation en double-aveugle (PUI-R6).", {
    x: 50,
    y: 60,
    size: 9,
    font,
    color: rgb(0.45, 0.5, 0.58),
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

export async function generateReceiptPdf(params: {
  eventTitle: string;
  participantName: string;
  participantEmail: string;
  categoryLabel: string;
  amount: number;
  transactionRef: string;
  paidAt: Date;
  verificationCode: string;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({ x: 40, y: 740, width: 515, height: 65, color: rgb(0, 0.518, 0.239) });
  page.drawText("PUI - R6 MANIFESTATIONS SCIENTIFIQUES", {
    x: 56,
    y: 780,
    size: 11,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText("RECU DE PAIEMENT OFFICIEL", {
    x: 56,
    y: 756,
    size: 18,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  const rows: [string, string][] = [
    ["Manifestation", params.eventTitle],
    ["Participant", params.participantName],
    ["E-mail", params.participantEmail],
    ["Catégorie", params.categoryLabel],
    ["Montant payé", `${params.amount.toLocaleString("fr-FR")} DZD`],
    ["Référence transaction", params.transactionRef],
    ["Date de paiement", params.paidAt.toLocaleString("fr-FR")],
    ["Code de vérification", params.verificationCode],
  ];

  let y = 690;
  for (const [label, value] of rows) {
    page.drawText(sanitizeAscii(label), { x: 50, y, size: 11, font: fontBold, color: rgb(0.3, 0.35, 0.45) });
    page.drawText(sanitizeAscii(value).slice(0, 62), { x: 220, y, size: 11, font, color: rgb(0.06, 0.09, 0.16) });
    page.drawLine({ start: { x: 50, y: y - 10 }, end: { x: 545, y: y - 10 }, thickness: 0.5, color: rgb(0.88, 0.9, 0.94) });
    y -= 34;
  }

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

export async function generateBadgePdf(params: {
  eventTitle: string;
  eventDates: string;
  venue: string;
  participantName: string;
  affiliation: string;
  categoryLabel: string;
  verificationCode: string;
  qrTargetUrl: string;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([420, 595]); // A5 portrait badge
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({ x: 0, y: 470, width: 420, height: 125, color: rgb(0, 0.518, 0.239) });
  page.drawRectangle({ x: 0, y: 464, width: 420, height: 6, color: rgb(0.784, 0.145, 0.173) });
  page.drawText("BADGE PARTICIPANT - PUI R6", {
    x: 28,
    y: 558,
    size: 10,
    font: fontBold,
    color: rgb(0.82, 0.89, 1),
  });
  page.drawText(sanitizeAscii(params.eventTitle).slice(0, 46), {
    x: 28,
    y: 530,
    size: 13,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(sanitizeAscii(`${params.eventDates} | ${params.venue}`).slice(0, 58), {
    x: 28,
    y: 492,
    size: 9.5,
    font,
    color: rgb(0.9, 0.94, 1),
  });

  page.drawText(sanitizeAscii(params.participantName), {
    x: 28,
    y: 415,
    size: 20,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  page.drawText(sanitizeAscii(params.affiliation), {
    x: 28,
    y: 386,
    size: 12,
    font,
    color: rgb(0.3, 0.36, 0.45),
  });

  page.drawRectangle({ x: 28, y: 332, width: 170, height: 28, color: rgb(0.784, 0.145, 0.173) });
  page.drawText(sanitizeAscii(params.categoryLabel.toUpperCase()), {
    x: 38,
    y: 342,
    size: 10.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  const qrPng = await QRCode.toBuffer(params.qrTargetUrl, { width: 180, margin: 1 });
  const qrImage = await doc.embedPng(qrPng);
  page.drawImage(qrImage, { x: 120, y: 110, width: 180, height: 180 });

  page.drawText(sanitizeAscii(`Code ATS : ${params.verificationCode}`), {
    x: 112,
    y: 84,
    size: 10,
    font: fontBold,
    color: rgb(0.25, 0.3, 0.38),
  });
  page.drawText("Presentez ce badge a l'accueil ATS pour validation.", {
    x: 88,
    y: 55,
    size: 9,
    font,
    color: rgb(0.45, 0.5, 0.58),
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

export async function generateCertificatePdf(params: {
  eventTitle: string;
  eventDates: string;
  venue: string;
  participantName: string;
  affiliation: string;
  categoryLabel: string;
  verificationCode: string;
  verifyUrl: string;
}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([842, 595]); // A4 landscape
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({
    x: 24,
    y: 24,
    width: 794,
    height: 547,
    borderColor: rgb(0, 0.518, 0.239),
    borderWidth: 3,
  });
  page.drawRectangle({
    x: 34,
    y: 34,
    width: 774,
    height: 527,
    borderColor: rgb(0.784, 0.145, 0.173),
    borderWidth: 1.5,
  });

  page.drawText("REPUBLIQUE ALGERIENNE DEMOCRATIQUE ET POPULAIRE", {
    x: 225,
    y: 525,
    size: 11,
    font: fontBold,
    color: rgb(0.25, 0.3, 0.4),
  });
  page.drawText("PUI - R6 MANIFESTATIONS SCIENTIFIQUES", {
    x: 268,
    y: 504,
    size: 11,
    font: fontBold,
    color: rgb(0.784, 0.145, 0.173),
  });

  page.drawText("ATTESTATION DE PARTICIPATION", {
    x: 225,
    y: 440,
    size: 26,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText("Le comite d'organisation certifie que :", {
    x: 90,
    y: 382,
    size: 13,
    font,
    color: rgb(0.25, 0.3, 0.38),
  });

  page.drawText(sanitizeAscii(params.participantName), {
    x: 90,
    y: 340,
    size: 24,
    font: fontBold,
    color: rgb(0, 0.518, 0.239),
  });
  page.drawText(sanitizeAscii(`Affiliation : ${params.affiliation}`), {
    x: 90,
    y: 312,
    size: 12,
    font,
    color: rgb(0.3, 0.35, 0.45),
  });

  page.drawText(
    sanitizeAscii(`a effectivement participe en qualite de ${params.categoryLabel} a la manifestation :`),
    { x: 90, y: 270, size: 12.5, font, color: rgb(0.2, 0.25, 0.33) }
  );

  page.drawText(sanitizeAscii(params.eventTitle).slice(0, 74), {
    x: 90,
    y: 238,
    size: 15,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText(sanitizeAscii(`Dates : ${params.eventDates}  |  Lieu : ${params.venue}`), {
    x: 90,
    y: 205,
    size: 11.5,
    font,
    color: rgb(0.25, 0.3, 0.38),
  });

  const qrPng = await QRCode.toBuffer(params.verifyUrl, { width: 130, margin: 1 });
  const qrImage = await doc.embedPng(qrPng);
  page.drawImage(qrImage, { x: 640, y: 78, width: 125, height: 125 });

  page.drawText(sanitizeAscii(`Verification : ${params.verificationCode}`), {
    x: 618,
    y: 58,
    size: 9.5,
    font: fontBold,
    color: rgb(0.25, 0.3, 0.38),
  });

  page.drawText("Delivre apres pointage de presence effectif.", {
    x: 90,
    y: 78,
    size: 10,
    font,
    color: rgb(0.45, 0.5, 0.58),
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
