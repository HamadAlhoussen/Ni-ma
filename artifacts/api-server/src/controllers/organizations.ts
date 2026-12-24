import type { RequestHandler } from "express";
import {
  CreateOrganizationBody,
  ListOrganizationsResponse,
  SetOrganizationStatusBody,
  UpdateOrganizationBody,
  UpdateOrganizationParams,
  UpdateOrganizationResponse,
} from "@workspace/api-zod";
import * as service from "../services/organizations";
import { parse } from "../validators/parse";

const idFrom = (params: unknown) => Number(parse(UpdateOrganizationParams, params).id);

export const list: RequestHandler = async (_req, res) => {
  res.json(ListOrganizationsResponse.parse(await service.listOrganizations()));
};

export const create: RequestHandler = async (req, res) => {
  const body = parse(CreateOrganizationBody, req.body);
  const organization = await service.createOrganization(body, req.user!.id);
  res.status(201).json(UpdateOrganizationResponse.parse(organization));
};

export const update: RequestHandler = async (req, res) => {
  const body = parse(UpdateOrganizationBody, req.body);
  const organization = await service.updateOrganization(idFrom(req.params), body, req.user!.id);
  res.json(UpdateOrganizationResponse.parse(organization));
};

export const verify: RequestHandler = async (req, res) => {
  const organization = await service.verifyOrganization(idFrom(req.params), req.user!.id);
  res.json(UpdateOrganizationResponse.parse(organization));
};

export const setStatus: RequestHandler = async (req, res) => {
  const { status } = parse(SetOrganizationStatusBody, req.body);
  const organization = await service.setAccountStatus(idFrom(req.params), status, req.user!.id);
  res.json(UpdateOrganizationResponse.parse(organization));
};
