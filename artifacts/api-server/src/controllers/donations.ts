import type { Request, RequestHandler } from "express";
import {
  AdminReleaseClaimBody,
  CancelBatchBody,
  ClearSafetyHoldBody,
  CreateDonationBody,
  CreateVehicleBody,
  GetBatchParams,
  GetBatchResponse,
  GetCoordinationResponse,
  GetDonationDefaultsResponse,
  ListAllBatchesResponse,
  ListVehiclesResponse,
  RecordAcceptanceBody,
  ReleaseClaimBody,
  ReserveBatchBody,
  StartBackupOutreachBody,
  UpdateVehicleBody,
  UpdateVehicleResponse,
} from "@workspace/api-zod";
import { sql } from "drizzle-orm";
import { HttpError } from "../lib/http-error";
import * as coordinationService from "../services/coordination";
import * as donations from "../services/donations";
import { expireStale } from "../services/expiry";
import { listBatches, rows } from "../services/queries";
import * as reservations from "../services/reservations";
import { imagePath, storeBatchImage } from "../services/uploads";
import * as vehicleService from "../services/vehicles";
import { parse } from "../validators/parse";

const idFrom = (req: Request) => Number(parse(GetBatchParams, req.params).id);
const orgOf = (req: Request) => req.user!.organizationId!;

const reasonOf = (value: string) => {
  const reason = value.trim();
  if (reason.length < 3) throw new HttpError(400, "اكتب السبب.");
  return reason;
};

async function detail(req: Request, batchId: number, claimId?: number) {
  await expireStale();
  return GetBatchResponse.parse(await donations.batchDetail(batchId, req.user!, claimId));
}

export const defaults: RequestHandler = async (req, res) => {
  res.json(GetDonationDefaultsResponse.parse(await donations.donationDefaults(orgOf(req))));
};

export const uploadImage: RequestHandler = async (req, res) => {
  if (!req.file) throw new HttpError(400, "اختر صورة.");
  res.status(201).json({ imageRef: await storeBatchImage(orgOf(req), req.file.buffer) });
};

export const create: RequestHandler = async (req, res) => {
  const body = parse(CreateDonationBody, req.body);
  const id = await donations.createDonation(body, req.user!);
  res.status(201).json(await detail(req, id));
};

export const get: RequestHandler = async (req, res) => {
  res.json(await detail(req, idFrom(req)));
};

export const image: RequestHandler = async (req, res) => {
  const id = idFrom(req);
  await donations.batchDetail(id, req.user!); // throws 404 unless the viewer may see the batch
  const [row] = await rows<{ url: string | null }>(sql`SELECT image_url AS url FROM food_batches WHERE id = ${id}`);
  const file = row?.url ? imagePath(row.url) : null;
  if (!file) throw new HttpError(404, "لا توجد صورة.");
  res.set("Cache-Control", "private, max-age=300").set("X-Content-Type-Options", "nosniff");
  res.sendFile(file);
};

export const cancel: RequestHandler = async (req, res) => {
  const id = idFrom(req);
  const { reason } = parse(CancelBatchBody, req.body);
  const user = req.user!;
  if (user.role === "charity") throw new HttpError(403, "لا تملك صلاحية إلغاء الدفعة.");
  await reservations.cancelBatch(id, reasonOf(reason), user.id, user.role === "donor" ? orgOf(req) : undefined);
  res.json(await detail(req, id));
};

export const listVehicles: RequestHandler = async (req, res) => {
  res.json(ListVehiclesResponse.parse(await vehicleService.listVehicles(orgOf(req))));
};

export const createVehicle: RequestHandler = async (req, res) => {
  const body = parse(CreateVehicleBody, req.body);
  const vehicle = await vehicleService.createVehicle(orgOf(req), body, req.user!.id);
  res.status(201).json(UpdateVehicleResponse.parse(vehicle));
};

export const updateVehicle: RequestHandler = async (req, res) => {
  const body = parse(UpdateVehicleBody, req.body);
  const vehicle = await vehicleService.updateVehicle(orgOf(req), idFrom(req), body, req.user!.id);
  res.json(UpdateVehicleResponse.parse(vehicle));
};

export const reserve: RequestHandler = async (req, res) => {
  const batchId = idFrom(req);
  const body = parse(ReserveBatchBody, req.body);
  const claimId = await reservations.reserve({
    ...body,
    batchId,
    charityId: orgOf(req),
    actorId: req.user!.id,
    source: "charity_app",
  });
  res.status(201).json(await detail(req, batchId, claimId));
};

async function claimBatchId(req: Request, claimId: number): Promise<number> {
  const [row] = await rows<{ batchId: number }>(sql`
    SELECT batch_id::int AS "batchId" FROM claims WHERE id = ${claimId} AND charity_id = ${orgOf(req)}`);
  if (!row) throw new HttpError(404, "الحجز غير موجود.");
  return row.batchId;
}

export const getClaim: RequestHandler = async (req, res) => {
  const claimId = idFrom(req);
  res.json(await detail(req, await claimBatchId(req, claimId), claimId));
};

export const releaseClaim: RequestHandler = async (req, res) => {
  const claimId = idFrom(req);
  const body = parse(ReleaseClaimBody, req.body);
  const batchId = await reservations.release({
    claimId,
    reason: reasonOf(body.reason),
    isSafetyRejection: body.isSafetyRejection,
    actorId: req.user!.id,
    charityId: orgOf(req),
  });
  res.json(await detail(req, batchId, claimId));
};

export const listAll: RequestHandler = async (_req, res) => {
  await expireStale();
  res.json(ListAllBatchesResponse.parse(await listBatches(sql`true`, 500)));
};

export const coordination: RequestHandler = async (req, res) => {
  res.json(GetCoordinationResponse.parse(await coordinationService.coordination(idFrom(req))));
};

export const recordAcceptance: RequestHandler = async (req, res) => {
  const batchId = idFrom(req);
  const body = parse(RecordAcceptanceBody, req.body);
  await reservations.reserve({ ...body, batchId, actorId: req.user!.id });
  res.status(201).json(await detail(req, batchId));
};

export const startBackup: RequestHandler = async (req, res) => {
  const batchId = idFrom(req);
  const { charityId } = parse(StartBackupOutreachBody, req.body);
  await coordinationService.startBackup(batchId, charityId, req.user!.id);
  res.json(await detail(req, batchId));
};

export const clearHold: RequestHandler = async (req, res) => {
  const batchId = idFrom(req);
  const { reason } = parse(ClearSafetyHoldBody, req.body);
  await reservations.clearHold(batchId, reasonOf(reason), req.user!.id);
  res.json(await detail(req, batchId));
};

export const adminRelease: RequestHandler = async (req, res) => {
  const body = parse(AdminReleaseClaimBody, req.body);
  const batchId = await reservations.release({
    claimId: idFrom(req),
    reason: reasonOf(body.reason),
    isSafetyRejection: body.isSafetyRejection,
    actorId: req.user!.id,
  });
  res.json(await detail(req, batchId));
};
