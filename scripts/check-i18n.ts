import { TRANSLATIONS } from "../src/lib/i18n";

function flatten(value: unknown, prefix = "", output = new Map<string, unknown>()) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, output);
    }
  } else {
    output.set(prefix, value);
  }
  return output;
}

const languages = ["fr", "en", "ar"] as const;
const maps = languages.map((lang) => flatten(TRANSLATIONS[lang]));
const keySets = maps.map((map) => new Set(map.keys()));
const base = keySets[0];
let failed = false;

for (let i = 1; i < languages.length; i++) {
  for (const key of base) {
    if (!keySets[i].has(key)) {
      console.error(`[i18n] Missing ${languages[i]} key: ${key}`);
      failed = true;
    }
  }
  for (const key of keySets[i]) {
    if (!base.has(key)) {
      console.error(`[i18n] Extra ${languages[i]} key: ${key}`);
      failed = true;
    }
  }
}

if (failed) process.exit(1);
console.log("[i18n] fr, en and ar have identical keys.");
