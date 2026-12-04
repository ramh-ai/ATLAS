import net from "node:net";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { createDB } from "mysql-memory-server";

const waitForMysql = (timeoutMs = 60_000) =>
  new Promise<void>((resolve, reject) => {
    const startedAt = Date.now();

    const check = () => {
      const socket = net.createConnection({ host: "127.0.0.1", port: 3306 });

      socket.once("connect", () => {
        socket.destroy();
        resolve();
      });

      socket.once("error", () => {
        socket.destroy();
        if (Date.now() - startedAt >= timeoutMs) {
          reject(new Error("MySQL did not start on port 3306"));
          return;
        }
        setTimeout(check, 500);
      });
    };

    check();
  });

const run = (command: string, args: string[]) => {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

async function main() {
  let ownsMysql = false;
  let db: Awaited<ReturnType<typeof createDB>> | undefined;

  try {
    await waitForMysql(1_000);
  } catch {
    ownsMysql = true;
    console.log("[dev] Starting embedded MySQL 8.4...");
    db = await createDB({
      version: "8.4.x",
      dbName: "pui_r6",
      username: "root",
      port: 3306,
      xEnabled: "OFF",
      downloadBinaryOnce: true,
      logLevel: "WARN",
    });
    await waitForMysql();
  }

  console.log("[dev] Preparing database schema and demo data...");
  run(process.platform === "win32" ? "npx.cmd" : "npx", [
    "prisma",
    "db",
    "push",
    "--skip-generate",
  ]);
  run(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "db:seed"]);

  console.log("[dev] Starting Next.js at http://localhost:3000");
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const app = spawn(process.execPath, [nextBin, "dev"], {
    cwd: process.cwd(),
    stdio: "inherit",
  });

  let stopping = false;
  const stop = async (code = 0) => {
    if (stopping) return;
    stopping = true;
    app.kill();
    if (ownsMysql && db) await db.stop();
    process.exit(code);
  };

  process.on("SIGINT", () => void stop(0));
  process.on("SIGTERM", () => void stop(0));
  app.on("exit", (code) => void stop(code ?? 0));
}

main().catch((error) => {
  console.error("[dev] Fatal error:", error);
  process.exit(1);
});
