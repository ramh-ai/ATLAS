import { prisma } from "./prisma";

export const DEFAULT_SYSTEM_SETTINGS = {
  id: "default",
  republicHeader: "République Algérienne Démocratique et Populaire",
  ministryHeader: "Ministère de l'Enseignement Supérieur et de la Recherche Scientifique",
  universityName: "Université Badji Mokhtar – Annaba",
  defaultSignatoryName: "Pr. Samira Khelifi",
  defaultSignatoryTitle: "La Rectrice de l'Université",
  delayInternationalDays: 90,
  delayNationalDays: 60,
  delayLocalDays: 30,
  reviewDelayDays: 15,
  paymentDeadlineDays: 15,
  paymentReminderDays: 7,
  maxSubmissionsPerAuthor: 3,
  maxAbstractWords: 300,
  maxPdfSizeMb: 10,
};

export async function getSystemSettings() {
  const existing = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });
  if (existing) return existing;

  return prisma.systemSettings.create({
    data: DEFAULT_SYSTEM_SETTINGS,
  });
}
