import type { RequestHandler } from "express";
import multer from "multer";
import { HttpError } from "../lib/http-error";

const single = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
}).single("image");

export const imageUpload: RequestHandler = (req, res, next) => {
  single(req, res, (error: unknown) => {
    if (!error) return next();
    next(new HttpError(400, "تعذّر رفع الصورة. الحد الأقصى 5 ميغابايت لصورة واحدة."));
  });
};
