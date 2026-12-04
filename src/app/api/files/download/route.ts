import { NextRequest, NextResponse } from "next/server";
import { readStoredBuffer, verifyLocalDownloadParams } from "@/lib/storage";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const key = searchParams.get("key") || "";
  const name = searchParams.get("name") || "document.pdf";
  const expires = searchParams.get("expires") || "";
  const sig = searchParams.get("sig") || "";

  if (!key || !expires || !sig) {
    return NextResponse.json({ error: "Paramètres de signature manquants." }, { status: 400 });
  }

  if (!verifyLocalDownloadParams(key, name, expires, sig)) {
    return NextResponse.json({ error: "URL signée invalide ou expirée." }, { status: 403 });
  }

  try {
    const buffer = await readStoredBuffer(key);
    const safeName = name.replace(/["\r\n]/g, "_");
    const contentType = safeName.endsWith(".csv")
      ? "text/csv; charset=utf-8"
      : "application/pdf";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Fichier introuvable." }, { status: 404 });
  }
}
