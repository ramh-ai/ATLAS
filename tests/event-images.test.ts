import { describe, expect, it } from "vitest";
import {
  EVENT_IMAGE_LIBRARY,
  MAX_EVENT_IMAGE_SIZE,
  isEventImageLibraryPath,
  validateEventImage,
} from "@/lib/event-image-library";

describe("Event card images", () => {
  it("accepts supported image bytes and rejects mismatched or unsupported formats", async () => {
    const png = new File(
      [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "event.png",
      { type: "image/png" }
    );
    const mismatched = new File([Buffer.from("not a jpeg")], "event.jpg", { type: "image/jpeg" });
    const svg = new File([Buffer.from("<svg/>")], "event.svg", { type: "image/svg+xml" });

    await expect(validateEventImage(png)).resolves.toMatchObject({
      contentType: "image/png",
      extension: "png",
    });
    await expect(validateEventImage(mismatched)).resolves.toMatchObject({
      error: "Le contenu du fichier ne correspond pas à son format image.",
    });
    await expect(validateEventImage(svg)).resolves.toMatchObject({
      error: "Formats acceptés : JPEG, PNG et WebP.",
    });
  });

  it("enforces the upload size limit and only accepts built-in library images", async () => {
    const oversized = new File([Buffer.alloc(MAX_EVENT_IMAGE_SIZE + 1)], "large.png", {
      type: "image/png",
    });

    await expect(validateEventImage(oversized)).resolves.toMatchObject({
      error: "L'image ne peut pas dépasser 5 Mo.",
    });
    expect(isEventImageLibraryPath(EVENT_IMAGE_LIBRARY[0].path)).toBe(true);
    expect(isEventImageLibraryPath("/event-images/unknown.svg")).toBe(false);
  });
});
