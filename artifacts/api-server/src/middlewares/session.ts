import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "@workspace/db";
import { SESSION_SECRET } from "../lib/env";

const PgStore = connectPgSimple(session);

export const SESSION_COOKIE = "nima.sid";

// SameSite=None + Partitioned keeps sign-in working inside the preview iframe;
// cross-site writes are blocked by the CSRF token.
export const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
  partitioned: true,
  path: "/",
} as const;

export const sessionMiddleware = session({
  name: SESSION_COOKIE,
  secret: SESSION_SECRET,
  store: new PgStore({ pool, tableName: "app_sessions" }),
  resave: false,
  saveUninitialized: false,
  cookie: { ...cookieOptions, maxAge: 8 * 60 * 60 * 1000 },
});
