import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import path from "path";
import fs from "fs";

async function main() {
  const dataDir = path.resolve(process.cwd(), ".local-pg");
  fs.mkdirSync(dataDir, { recursive: true });

  const db = new PGlite(dataDir);
  await db.waitReady;

  const port = Number(process.env.PG_PORT || 5432);
  const host = process.env.PG_HOST || "127.0.0.1";

  const server = new PGLiteSocketServer({
    db,
    port,
    host,
    maxConnections: 32,
  });

  await server.start();
  console.log(`[local-pg] PGlite socket server listening on ${host}:${port} (data: ${dataDir})`);

  const shutdown = async () => {
    console.log("[local-pg] Shutting down...");
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[local-pg] Fatal error:", err);
  process.exit(1);
});
