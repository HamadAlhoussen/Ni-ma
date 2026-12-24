import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import type { RequestHandler } from "express";
import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { db, organizations, users } from "@workspace/db";
import { HttpError } from "../lib/http-error";

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: "donor" | "charity" | "admin";
  organizationId: number | null;
  organizationName: string | null;
  isVerified: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface User extends AuthUser {}
  }
}

async function findUser(where: ReturnType<typeof eq>) {
  const [row] = await db
    .select({ user: users, org: organizations })
    .from(users)
    .leftJoin(organizations, eq(organizations.userId, users.id))
    .where(where);
  return row;
}

function toAuthUser({ user, org }: NonNullable<Awaited<ReturnType<typeof findUser>>>): AuthUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    organizationId: org?.id ?? null,
    organizationName: org?.name ?? null,
    // BR-01: the organization type must agree with the role.
    isVerified: user.role === "admin" || (!!org?.isVerified && org.orgType === user.role),
  };
}

// Compared against when the email is unknown so both cases take similar time.
const dummyHash = bcrypt.hashSync("not-a-real-password", 12);

passport.use(
  new LocalStrategy({ usernameField: "email" }, (email, password, done) => {
    void (async () => {
      const row = await findUser(eq(users.email, email.trim().toLowerCase()));
      const matches = await bcrypt.compare(password, row?.user.passwordHash ?? dummyHash);
      if (!row || !matches) {
        return done(null, false, { message: "البريد الإلكتروني أو كلمة المرور غير صحيحة." });
      }
      if (row.user.status !== "active") {
        return done(null, false, { message: "هذا الحساب غير مفعّل. تواصل مع إدارة نِعمة." });
      }
      done(null, toAuthUser(row));
    })().catch(done);
  }),
);

passport.serializeUser((user, done) => done(null, user.id));

// Status is re-read on every request (FR-02), so blocking takes effect at once.
passport.deserializeUser((id: number, done) => {
  findUser(eq(users.id, id))
    .then((row) => done(null, row && row.user.status === "active" ? toAuthUser(row) : false))
    .catch(done);
});

export function requireUser(...roles: AuthUser["role"][]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw new HttpError(401, "يرجى تسجيل الدخول.");
    if (roles.length && !roles.includes(req.user.role)) {
      throw new HttpError(403, "لا تملك صلاحية الوصول إلى هذه الصفحة.");
    }
    next();
  };
}

/** Operational access for donors and charities needs a verified organization. */
export const requireVerified: RequestHandler = (req, _res, next) => {
  if (req.user?.role !== "admin" && (!req.user?.isVerified || !req.user.organizationId)) {
    throw new HttpError(403, "لم يتم التحقق من منظمتكم بعد. ستتواصل معكم إدارة نِعمة.");
  }
  next();
};

export { passport };
