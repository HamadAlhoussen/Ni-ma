import type { RequestHandler } from "express";
import {
  GetAdminDashboardResponse,
  GetCharityDashboardResponse,
  GetDonorDashboardResponse,
  GetLandingResponse,
} from "@workspace/api-zod";
import { adminDashboard, charityDashboard, donorDashboard } from "../services/dashboards";
import { expireStale } from "../services/expiry";
import { landing } from "../services/public";

export const getLanding: RequestHandler = async (_req, res) => {
  res.json(GetLandingResponse.parse(await landing()));
};

export const getDonorDashboard: RequestHandler = async (req, res) => {
  await expireStale();
  res.json(GetDonorDashboardResponse.parse(await donorDashboard(req.user!.organizationId!)));
};

export const getCharityDashboard: RequestHandler = async (req, res) => {
  await expireStale();
  res.json(GetCharityDashboardResponse.parse(await charityDashboard(req.user!.organizationId!)));
};

export const getAdminDashboard: RequestHandler = async (_req, res) => {
  await expireStale();
  res.json(GetAdminDashboardResponse.parse(await adminDashboard()));
};
