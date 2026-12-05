import { describe, expect, it } from "vitest";
import { extractQrCode } from "../src/lib/qr-code";
import { buildVerificationUrl, getPublicAppUrl } from "../src/lib/qr";

describe("extractQrCode", () => {
  it("extracts a code from a public verification URL", () => {
    expect(extractQrCode("https://events.example/verify/ATT-code%2F123")).toBe(
      "ATT-code/123"
    );
  });

  it("extracts a code from a query URL and accepts a raw code", () => {
    expect(extractQrCode("https://events.example/verify?code=REC-123")).toBe("REC-123");
    expect(extractQrCode("  ATT-raw-code  ")).toBe("ATT-raw-code");
  });

  it("builds verification links from the configured app origin and encodes the token", () => {
    expect(getPublicAppUrl("")).toBe("http://localhost:3000");
    expect(getPublicAppUrl("https://events.example/")).toBe("https://events.example");
    expect(buildVerificationUrl("ATT/code", "https://events.example/")).toBe(
      "https://events.example/verify/ATT%2Fcode"
    );
  });
});
