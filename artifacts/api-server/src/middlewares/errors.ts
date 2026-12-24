import type { ErrorRequestHandler } from "express";
import { HttpError } from "../lib/http-error";

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  const code = error?.cause?.code ?? error?.code;
  if (code === "23505") {
    res.status(409).json({ error: "البريد الإلكتروني أو رقم الهاتف مستخدم مسبقًا." });
    return;
  }
  if (error?.type === "entity.parse.failed") {
    res.status(400).json({ error: "صيغة الطلب غير صحيحة." });
    return;
  }
  req.log.error({ err: error }, "Unhandled request error");
  res.status(500).json({ error: "حدث خطأ غير متوقع. حاول مجددًا." });
};
