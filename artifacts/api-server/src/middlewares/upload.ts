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
    next(
      new HttpError(
        400,
        "تعذّر رفع الصورة. الحد الأقصى 5 ميغابايت لصورة واحدة.",
      ),
    );
  });
};

function formUpload(names: string[]): RequestHandler {
  const parse = multer({
    storage: multer.memoryStorage(),
    limits: {
      files: names.length,
      fileSize: 5 * 1024 * 1024,
      fields: 10,
      fieldSize: 8192,
    },
  }).fields(names.map((name) => ({ name, maxCount: 1 })));
  return (req, res, next) =>
    parse(req, res, (error: unknown) =>
      next(
        error
          ? new HttpError(
              400,
              "تعذّر رفع الصور. الحد الأقصى لكل صورة 5 ميغابايت.",
            )
          : undefined,
      ),
    );
}
export const evidenceUpload = formUpload(["pickup", "delivery"]);
export const logoUpload = formUpload(["logo"]);
