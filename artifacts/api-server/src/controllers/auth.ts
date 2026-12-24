import type { Request, RequestHandler } from "express";
import { GetSessionResponse, LoginBody } from "@workspace/api-zod";
import { HttpError } from "../lib/http-error";
import { passport, type AuthUser } from "../middlewares/auth";
import { csrfTokenFor } from "../middlewares/csrf";
import { cookieOptions, SESSION_COOKIE } from "../middlewares/session";
import { parse } from "../validators/parse";

// The response schema strips anything not in the public contract.
const sessionInfo = (req: Request) =>
  GetSessionResponse.parse({ user: req.user ?? null, csrfToken: csrfTokenFor(req) });

export const getSession: RequestHandler = (req, res) => {
  res.json(sessionInfo(req));
};

export const login: RequestHandler = (req, res, next) => {
  req.body = parse(LoginBody, req.body);
  passport.authenticate("local", (error: unknown, user: AuthUser | false, info?: { message?: string }) => {
    if (error) return next(error);
    if (!user) return next(new HttpError(401, info?.message ?? "تعذّر تسجيل الدخول."));
    // passport regenerates the session here (rotation on login).
    req.logIn(user, (loginError) => {
      if (loginError) return next(loginError);
      res.json(sessionInfo(req));
    });
  })(req, res, next);
};

export const logout: RequestHandler = (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie(SESSION_COOKIE, cookieOptions);
    res.status(204).end();
  });
};
