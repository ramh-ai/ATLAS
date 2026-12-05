import { prisma } from "../src/lib/prisma";

async function main() {
  const updated = await prisma.$executeRaw`
    UPDATE \`Session\` AS session
    INNER JOIN \`Event\` AS event ON event.id = session.eventId
    SET session.publishedAt = event.publishedAt
    WHERE session.publishedAt IS NULL
      AND event.status = 'PUBLISHED'
      AND event.publishedAt IS NOT NULL
  `;
  console.info(`Marked ${updated} existing sessions as published.`);
}

main()
  .catch((error) => {
    console.error("Failed to backfill published sessions.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
