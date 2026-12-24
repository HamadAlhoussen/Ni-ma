import { randomUUID } from "node:crypto";
import { mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { Request, RequestHandler } from "express";
import { sql } from "drizzle-orm";
import { HttpError } from "../lib/http-error";
import { UPLOAD_DIR } from "./uploads";
import { rows } from "./queries";
import { APP_TIMEZONE } from "../lib/env";

export function fileOf(req: Request, key: string) {
  return !Array.isArray(req.files) ? req.files?.[key]?.[0] : undefined;
}
// Decode before accepting a photo; re-encoding also strips GPS/EXIF and trailing data.
export async function store(
  file: Express.Multer.File,
  folder: "logos" | "evidence",
  created: string[],
) {
  const image = sharp(file.buffer, {
    limitInputPixels: 40000000,
    failOn: "warning",
  });
  const invalid = new HttpError(
    400,
    "اختر صورة سليمة بصيغة JPEG أو PNG أو WebP.",
  );
  const meta = await image.metadata().catch(() => {
    throw invalid;
  });
  if (
    !["jpeg", "png", "webp"].includes(meta.format) ||
    file.mimetype !== `image/${meta.format}`
  )
    throw invalid;
  const bytes = await image
    .rotate()
    .resize({
      width: folder === "logos" ? 800 : 2400,
      withoutEnlargement: true,
    })
    .webp({ quality: 88 })
    .toBuffer()
    .catch(() => {
      throw invalid;
    });
  const name = randomUUID() + ".webp";
  const dest = path.join(UPLOAD_DIR, folder, name);
  await mkdir(path.dirname(dest), { recursive: true });
  created.push(dest);
  await writeFile(dest, bytes, { flag: "wx", mode: 0o600 });
  return folder === "logos" ? `api/logos/${name}` : name;
}
export async function withFiles<T>(work: (created: string[]) => Promise<T>) {
  const created: string[] = [];
  try {
    return await work(created);
  } catch (e) {
    await Promise.allSettled(created.map((f) => rm(f, { force: true })));
    throw e;
  }
}
const valid = /^[0-9a-f-]{36}\.webp$/;
const missing = () => new HttpError(404, "الصورة غير متاحة.");
export const logo: RequestHandler = async (req, res) => {
  const name = String(req.params.name);
  if (!valid.test(name)) throw missing();
  const url = `api/logos/${name}`;
  const [match] =
    await rows(sql`select 1 from organizations o join users u on u.id=o.user_id where o.logo_url=${url} and
 (${req.user?.role === "admin"} or o.id=${req.user?.organizationId ?? null} or (o.org_type='donor' and u.role='donor' and u.status='active' and o.is_verified and o.public_display_consent and o.consented_at is not null and o.is_featured))
 union all select 1 from sponsors s where s.logo_url=${url} and (${req.user?.role === "admin"} or (s.status='active' and s.is_featured and s.public_display_consent and exists(select 1 from sponsorship_agreements a where a.sponsor_id=s.id and a.status='active' and (now() at time zone ${APP_TIMEZONE})::date between a.start_date and a.end_date)))`);
  if (!match) throw missing();
  res
    .set("Cache-Control", "private, no-store")
    .sendFile(path.join(UPLOAD_DIR, "logos", name));
};
export const evidence: RequestHandler = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) throw missing();
  const [photo] = await rows<{ name: string }>(
    sql`select p.photo_url as name from handover_photos p join handovers h on h.id=p.handover_id join claims c on c.id=h.claim_id where c.id=${id} and p.photo_type::text=${String(req.params.kind)} and (${req.user!.role === "admin"} or c.charity_id=${req.user!.organizationId})`,
  );
  if (photo && /^evidence\/demo-\d+\.jpg$/.test(photo.name))
    photo.name = path.basename(photo.name);
  else if (!photo || !valid.test(photo.name)) throw missing();
  res
    .set("Cache-Control", "private, no-store")
    .sendFile(path.join(UPLOAD_DIR, "evidence", photo.name));
};
