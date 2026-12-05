import crypto from "crypto";
export { extractQrCode } from "./qr-code";

export type AppRole =
  | "PARTICIPANT"
  | "AUTHOR"
  | "SPEAKER"
  | "REVIEWER"
  | "SCIENTIFIC_COMMITTEE"
  | "ORGANIZING_COMMITTEE"
  | "VOLUNTEER"
  | "ATS";

function signingSecret(): string {
  return process.env.FILE_SIGNING_SECRET || process.env.JWT_SECRET || "pui-r6-dev-fallback-secret-2026";
}

export function generateOpaqueQrCode(prefix = "QR"): string {
  const random = crypto.randomBytes(18).toString("base64url");
  const signature = crypto
    .createHmac("sha256", signingSecret())
    .update(random)
    .digest("base64url")
    .slice(0, 16);
  return `${prefix}-${random}-${signature}`;
}

export function verifyOpaqueQrCode(code: string): boolean {
  const lastDash = code.lastIndexOf("-");
  if (lastDash < 1) return false;
  const random = code.slice(code.indexOf("-") + 1, lastDash);
  const signature = code.slice(lastDash + 1);
  if (!random || signature.length !== 16) return false;
  const expected = crypto
    .createHmac("sha256", signingSecret())
    .update(random)
    .digest("base64url")
    .slice(0, 16);
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}
