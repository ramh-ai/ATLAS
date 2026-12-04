import { NextRequest, NextResponse } from "next/server";

const MOCK_R13_ROOMS = [
  { code: "R13-AUD-01", name: "Auditorium Central", capacity: 350, equipment: "Visioconférence, Sono, Traduction" },
  { code: "R13-AMP-A", name: "Amphithéâtre A (Sciences)", capacity: 200, equipment: "Projecteur 4K, Micros HF" },
  { code: "R13-AMP-B", name: "Amphithéâtre B (Informatique)", capacity: 160, equipment: "Projecteur HD, Enregistrement" },
  { code: "R13-SAL-102", name: "Salle Atelier 102", capacity: 45, equipment: "Écran interactif, Tableau" },
  { code: "R13-SAL-204", name: "Salle Conférences LRI", capacity: 60, equipment: "Visioconférence, Wi-Fi Pro" },
];

export async function GET(req: NextRequest) {
  const minCapacity = Number(req.nextUrl.searchParams.get("minCapacity") || 0);
  const rooms = MOCK_R13_ROOMS.filter((r) => r.capacity >= minCapacity).map((r) => ({
    ...r,
    available: true,
    source: "R13-CAMPUS-API-MOCK",
  }));

  return NextResponse.json({ rooms, checkedAt: new Date().toISOString() });
}
