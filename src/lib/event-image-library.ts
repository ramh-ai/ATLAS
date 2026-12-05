export const EVENT_IMAGE_LIBRARY = [
  { path: "/event-images/research.svg", label: "Recherche scientifique" },
  { path: "/event-images/technology.svg", label: "Technologie & IA" },
  { path: "/event-images/life-sciences.svg", label: "Sciences du vivant" },
] as const;

export type EventImageLibraryPath = (typeof EVENT_IMAGE_LIBRARY)[number]["path"];

export function isEventImageLibraryPath(value: string): value is EventImageLibraryPath {
  return EVENT_IMAGE_LIBRARY.some((image) => image.path === value);
}

export function getEventImageSrc(eventId: string, imageKey: string | null): string | null {
  if (!imageKey) return null;
  if (imageKey.startsWith("library:")) return imageKey.slice("library:".length);
  return `/api/events/${eventId}/image`;
}

export const MAX_EVENT_IMAGE_SIZE = 5 * 1024 * 1024;

export async function validateEventImage(file: File) {
  if (file.size === 0) return { error: "Le fichier image est vide." } as const;
  if (file.size > MAX_EVENT_IMAGE_SIZE) {
    return { error: "L'image ne peut pas dépasser 5 Mo." } as const;
  }

  const allowedTypes = {
    "image/jpeg": { extension: "jpg", signature: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
    "image/png": { extension: "png", signature: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    "image/webp": { extension: "webp", signature: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
  } as const;
  const type = allowedTypes[file.type as keyof typeof allowedTypes];
  if (!type) {
    return { error: "Formats acceptés : JPEG, PNG et WebP." } as const;
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!type.signature(buffer)) {
    return { error: "Le contenu du fichier ne correspond pas à son format image." } as const;
  }

  return { buffer, contentType: file.type, extension: type.extension } as const;
}
