import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { canManageEvent, forbiddenResponse, requireAuth } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { readStoredBuffer, uploadBuffer } from "@/lib/storage";
import { isEventImageLibraryPath, validateEventImage } from "@/lib/event-image-library";

type RouteContext = { params: Promise<{ id: string }> };

async function findEvent(id: string) {
  return prisma.event.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      imageKey: true,
      imageContentType: true,
      organizerId: true,
      facultyId: true,
      departmentId: true,
      laboratoryId: true,
    },
  });
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const event = await findEvent(id);
  if (!event || !event.imageKey || event.imageKey.startsWith("library:")) {
    return NextResponse.json({ error: "Image introuvable." }, { status: 404 });
  }

  if (event.status !== "PUBLISHED") {
    const user = await getSessionUser();
    if (!user || !canManageEvent(user, event)) {
      return forbiddenResponse();
    }
  }

  try {
    const buffer = await readStoredBuffer(event.imageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": event.imageContentType || "application/octet-stream",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[GET /api/events/[id]/image]", error);
    return NextResponse.json({ error: "Impossible de charger l'image." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, context: RouteContext) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await findEvent(id);
  if (!event) return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  if (!canManageEvent(auth.user, event)) {
    return forbiddenResponse("Vous n'avez pas les droits de modification sur cette manifestation.");
  }

  const formData = await req.formData();
  const imageField = formData.get("image");
  const imageLibraryPath = formData.get("imageLibraryPath");
  if (imageField instanceof File && typeof imageLibraryPath === "string") {
    return NextResponse.json({ error: "Choisissez une image ou téléversez un fichier, pas les deux." }, { status: 400 });
  }

  let imageKey: string;
  let imageContentType: string | null;
  if (imageField instanceof File) {
    const validatedImage = await validateEventImage(imageField);
    if ("error" in validatedImage) {
      return NextResponse.json({ error: validatedImage.error }, { status: 400 });
    }
    imageKey = `event-images/${id}/${randomUUID()}.${validatedImage.extension}`;
    imageContentType = validatedImage.contentType;
    await uploadBuffer(imageKey, validatedImage.buffer, imageContentType);
  } else if (imageField === null && typeof imageLibraryPath === "string" && isEventImageLibraryPath(imageLibraryPath)) {
    imageKey = `library:${imageLibraryPath}`;
    imageContentType = null;
  } else {
    return NextResponse.json({ error: "Image ou choix de bibliothèque requis." }, { status: 400 });
  }

  await prisma.event.update({
    where: { id },
    data: { imageKey, imageContentType },
  });
  await recordAudit({
    actorId: auth.user.id,
    action: "EVENT_IMAGE_UPDATED",
    entityType: "Event",
    entityId: event.id,
    metadata: { imageKey },
  });

  return NextResponse.json({ imageKey });
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const event = await findEvent(id);
  if (!event) return NextResponse.json({ error: "Manifestation introuvable." }, { status: 404 });
  if (!canManageEvent(auth.user, event)) {
    return forbiddenResponse("Vous n'avez pas les droits de modification sur cette manifestation.");
  }

  await prisma.event.update({
    where: { id },
    data: { imageKey: null, imageContentType: null },
  });
  await recordAudit({
    actorId: auth.user.id,
    action: "EVENT_IMAGE_REMOVED",
    entityType: "Event",
    entityId: event.id,
  });

  return NextResponse.json({ success: true });
}
