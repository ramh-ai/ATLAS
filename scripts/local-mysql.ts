import { createDB } from "mysql-memory-server";

async function main() {
  console.log("[local-mysql] Starting MySQL 8.4 server on port 3306...");
  const db = await createDB({
    version: "8.4.x",
    dbName: "pui_r6",
    username: "root",
    port: 3306,
    xEnabled: "OFF",
    downloadBinaryOnce: true,
    logLevel: "WARN",
  });

  console.log(
    `[local-mysql] MySQL ${db.mysql.version} ready on 127.0.0.1:${db.port} (db: ${db.dbName}, user: ${db.username})`
  );

  const shutdown = async () => {
    console.log("[local-mysql] Stopping MySQL...");
    await db.stop();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[local-mysql] Fatal error:", err);
  process.exit(1);
});
