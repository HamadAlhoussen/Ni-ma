import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { HttpError } from "../lib/http-error";

declare module "express-session" {
  interface SessionData {
    csrfToken?: string;
  }
}

export function csrfTokenFor(req: Request): string {
  req.session.csrfToken ??= randomBytes(32).toString("hex");
  return req.session.csrfToken;
}

export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  const expected = Buffer.from(req.session.csrfToken ?? "");
  const given = Buffer.from(req.get("x-csrf-token") ?? "");
  if (!expected.length || expected.length !== given.length || !timingSafeEqual(expected, given)) {
    throw new HttpError(403, "انتهت صلاحية الصفحة. حدّث الصفحة وحاول مجددًا.");
  }
  next();
};
