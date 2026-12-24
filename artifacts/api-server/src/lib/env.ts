export const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Damascus";

const secret = process.env.SESSION_SECRET;
if (!secret || secret.length < 32) {
  throw new Error("SESSION_SECRET must be set and at least 32 characters long");
}
export const SESSION_SECRET: string = secret;
