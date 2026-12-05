import { afterAll, describe, expect, it } from "vitest";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";
let createdEventId: string | null = null;

async function loginAsOrganizer() {
  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "organisateur@univ.dz", password: "Demo2026!" }),
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")?.match(/pui_session=[^;]+/)?.[0];
  if (!cookie) throw new Error("Missing organizer session cookie");
  return cookie;
}

describe("Event image API", () => {
  afterAll(async () => {
    if (!createdEventId || !process.env.DATABASE_URL) return;
    const { prisma } = await import("@/lib/prisma");
    await prisma.event.delete({ where: { id: createdEventId } });
  });

  it("persists creator-uploaded images and supports library replacement and removal", async () => {
    const cookie = await loginAsOrganizer();
    const formData = new FormData();
    formData.append(
      "event",
      JSON.stringify({
        title: `Image test ${Date.now()}`,
        type: "WORKSHOP",
        startDate: "2028-06-20",
        endDate: "2028-06-20",
        venue: "Test room",
        objectives: "Testing event card image persistence",
        action: "draft",
      })
    );
    const imageBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r4sAAAAASUVORK5CYII=",
      "base64"
    );
    formData.append("image", new File([imageBytes], "event.png", { type: "image/png" }));

    const created = await fetch(`${BASE_URL}/api/events`, {
      method: "POST",
      headers: { Cookie: cookie },
      body: formData,
    });
    const createdData = await created.json();
    expect(created.status).toBe(201);
    const eventId: string = createdData.event.id;
    createdEventId = eventId;
    expect(createdData.event.imageKey).toMatch(/^event-images\//);

    const unauthorizedImage = await fetch(`${BASE_URL}/api/events/${eventId}/image`);
    expect(unauthorizedImage.status).toBe(403);

    const uploadedImage = await fetch(`${BASE_URL}/api/events/${eventId}/image`, {
      headers: { Cookie: cookie },
    });
    expect(uploadedImage.status).toBe(200);
    expect(uploadedImage.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await uploadedImage.arrayBuffer())).toEqual(imageBytes);

    const replacement = new FormData();
    replacement.append("imageLibraryPath", "/event-images/technology.svg");
    const updated = await fetch(`${BASE_URL}/api/events/${eventId}/image`, {
      method: "PUT",
      headers: { Cookie: cookie },
      body: replacement,
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).imageKey).toBe("library:/event-images/technology.svg");

    const removed = await fetch(`${BASE_URL}/api/events/${eventId}/image`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    expect(removed.status).toBe(200);

    const { prisma } = await import("@/lib/prisma");
    const persistedEvent = await prisma.event.findUnique({
      where: { id: eventId },
      select: { imageKey: true, imageContentType: true },
    });
    expect(persistedEvent).toEqual({ imageKey: null, imageContentType: null });
  });
});
