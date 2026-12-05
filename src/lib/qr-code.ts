export function extractQrCode(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/(?:verify|checkin)\/([^/?#]+)/i);
  if (match) return decodeCode(match[1]);

  const queryMatch = trimmed.match(/[?&]code=([^&#]+)/i);
  if (queryMatch) return decodeCode(queryMatch[1]);

  return trimmed;
}

function decodeCode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
