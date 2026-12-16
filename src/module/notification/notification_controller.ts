import { prisma } from "../../util/prisma.util.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Request, Response } from "express";
import { sendSuccess, AppError } from "../../middleware/response_hanlder.ts";
import type { ListNotificationQuery } from "./notification_validate.ts";

//logic

const serializeNotification = (n: {
  id: number;
  userId: number;
  title: string;
  message: string;
  type: string;
  data: Prisma.JsonValue;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}) => ({
  id: n.id,
  userId: n.userId,
  title: n.title,
  message: n.message,
  type: n.type,
  data: n.data,
  isRead: n.isRead,
  createdAt: n.createdAt,
  updatedAt: n.updatedAt,
  created_at: n.createdAt,
  updated_at: n.updatedAt,
});

const listNotifications = async (
  targetUserId: number,
  actor: { userId: number; role: string },
  q: ListNotificationQuery
) => {
  if (targetUserId !== actor.userId && actor.role !== "admin") {
    throw new AppError("you dont have premission", 403, "FORBIDDEN");
  }

  const where: Prisma.NotificationWhereInput = { userId: targetUserId };
  if (q.isRead !== undefined) where.isRead = q.isRead;

  const [notifications, total] = await prisma.$transaction([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: q.order === "ASC" ? "asc" : "desc" },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.notification.count({ where }),
  ]);

  return {
    data: notifications.map(serializeNotification),
    totalCount: total,
    currentPage: q.page,
    totalPages: Math.ceil(total / q.limit),
  };
};

const markNotificationAsRead = async (
  notificationId: number,
  actor: { userId: number; role: string }
) => {
  const notification = await prisma.notification.findUnique({
    where: { id: notificationId },
  });
  if (!notification) throw new AppError("Notification not found", 404, "NOTIFICATION_NOT_FOUND");
  if (notification.userId !== actor.userId && actor.role !== "admin") {
    throw new AppError("you dont have premission", 403, "FORBIDDEN");
  }

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: { isRead: true },
  });

  return { id: updated.id, isRead: updated.isRead };
};

//controller

const getNotifications = async (req: Request, res: Response) => {
  const userId = Number(req.params.userId);
  const q = res.locals.query as ListNotificationQuery;
  const data = await listNotifications(userId, req.user!, q);
  sendSuccess(res, data);
};

const markAsRead = async (req: Request, res: Response) => {
  const notificationId = Number(req.params.notificationId);
  const data = await markNotificationAsRead(notificationId, req.user!);
  sendSuccess(res, data, { message: "Notification marked as read" });
};

export default {
  getNotifications,
  markAsRead,
};
