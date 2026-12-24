import { and, desc, eq } from "drizzle-orm";
import type { RequestHandler } from "express";
import { ListNotificationsResponse, MarkNotificationReadParams } from "@workspace/api-zod";
import { db, notifications } from "@workspace/db";
import { HttpError } from "../lib/http-error";
import { expireStale } from "../services/expiry";
import { parse } from "../validators/parse";

export const list: RequestHandler = async (req, res) => {
  await expireStale();
  const result = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, req.user!.id))
    .orderBy(desc(notifications.createdAt))
    .limit(20);
  res.json(ListNotificationsResponse.parse(result));
};

export const markRead: RequestHandler = async (req, res) => {
  const { id } = parse(MarkNotificationReadParams, req.params);
  const updated = await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, Number(id)), eq(notifications.userId, req.user!.id)))
    .returning({ id: notifications.id });
  if (!updated.length) throw new HttpError(404, "الإشعار غير موجود.");
  res.status(204).end();
};
