import { prisma } from "./prisma";
import type { Prisma } from "@prisma/client";

export async function recordAudit(params: {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before?: Prisma.InputJsonValue | null;
  after?: Prisma.InputJsonValue | null;
  reason?: string | null;
  metadata?: Prisma.InputJsonValue;
}) {
  return prisma.auditLog.create({
    data: {
      actorId: params.actorId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      beforeJson: params.before ?? undefined,
      afterJson: params.after ?? undefined,
      reason: params.reason ?? null,
      metadataJson: params.metadata,
    },
  });
}
