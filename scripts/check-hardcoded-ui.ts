import fs from "fs";
import path from "path";

const roots = [
  "src/app/ats/scan",
  "src/app/verify",
  "src/components/LanguageSwitcher.tsx",
];

const forbidden = [
  "Scanner un badge QR",
  "Activer caméra",
  "Caméra indisponible",
  "Code badge ou URL QR",
];

const offenders: string[] = [];

function visit(target: string) {
  const absolute = path.resolve(target);
  if (!fs.existsSync(absolute)) return;
  const stat = fs.statSync(absolute);
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(absolute)) visit(path.join(target, name));
    return;
  }
  if (!target.endsWith(".tsx") && !target.endsWith(".ts")) return;
  const content = fs.readFileSync(target, "utf8");
  for (const text of forbidden) {
    if (content.includes(text)) offenders.push(`${target}: ${text}`);
  }
}

for (const root of roots) visit(root);
if (offenders.length) {
  for (const offender of offenders) console.error(`[hardcoded-ui] ${offender}`);
  process.exit(1);
}
console.log("[hardcoded-ui] No known scan/verify French literals remain.");
