import type { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "./db";

export interface NotificationInput {
  recipientProfileId: string;
  type: NotificationType;
  title: string;
  message: string;
  linkUrl?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
}

type DbLike = Prisma.TransactionClient | typeof prisma;

export async function createNotification(
  input: NotificationInput,
  db: DbLike = prisma
) {
  return db.notification.create({
    data: {
      recipientProfileId: input.recipientProfileId,
      type: input.type,
      title: input.title,
      message: input.message,
      linkUrl: input.linkUrl,
      relatedEntityType: input.relatedEntityType,
      relatedEntityId: input.relatedEntityId,
    },
  });
}

export async function createBulkNotifications(
  inputs: NotificationInput[],
  db: DbLike = prisma
) {
  if (inputs.length === 0) return;
  return db.notification.createMany({
    data: inputs.map((i) => ({
      recipientProfileId: i.recipientProfileId,
      type: i.type,
      title: i.title,
      message: i.message,
      linkUrl: i.linkUrl,
      relatedEntityType: i.relatedEntityType,
      relatedEntityId: i.relatedEntityId,
    })),
  });
}
