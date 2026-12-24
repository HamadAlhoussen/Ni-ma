import { Router, type IRouter } from "express";
import * as auth from "../controllers/auth";
import * as dashboards from "../controllers/dashboards";
import * as donations from "../controllers/donations";
import * as notifications from "../controllers/notifications";
import * as organizations from "../controllers/organizations";
import { requireUser, requireVerified } from "../middlewares/auth";
import { imageUpload } from "../middlewares/upload";
import healthRouter from "./health";

const router: IRouter = Router();

router.use(healthRouter);
router.get("/public/landing", dashboards.getLanding);

router.get("/auth/session", auth.getSession);
router.post("/auth/login", auth.login);
router.post("/auth/logout", auth.logout);

router.get("/donor/dashboard", requireUser("donor"), requireVerified, dashboards.getDonorDashboard);
router.get("/charity/dashboard", requireUser("charity"), requireVerified, dashboards.getCharityDashboard);

const donor = [requireUser("donor"), requireVerified];
router.get("/donor/form-defaults", donor, donations.defaults);
router.post("/donor/batch-images", donor, imageUpload, donations.uploadImage);
router.post("/donor/batches", donor, donations.create);

// Ownership is checked per record in the services.
const member = [requireUser(), requireVerified];
router.get("/batches/:id", member, donations.get);
router.get("/batches/:id/image", member, donations.image);
router.post("/batches/:id/cancel", member, donations.cancel);

const charity = [requireUser("charity"), requireVerified];
router.get("/charity/vehicles", charity, donations.listVehicles);
router.post("/charity/vehicles", charity, donations.createVehicle);
router.patch("/charity/vehicles/:id", charity, donations.updateVehicle);
router.post("/charity/batches/:id/reserve", charity, donations.reserve);
router.get("/charity/claims/:id", charity, donations.getClaim);
router.post("/charity/claims/:id/release", charity, donations.releaseClaim);

router.get("/notifications", requireUser(), notifications.list);
router.post("/notifications/:id/read", requireUser(), notifications.markRead);

const admin: IRouter = Router();
admin.use(requireUser("admin"));
admin.get("/dashboard", dashboards.getAdminDashboard);
admin.get("/organizations", organizations.list);
admin.post("/organizations", organizations.create);
admin.patch("/organizations/:id", organizations.update);
admin.post("/organizations/:id/verify", organizations.verify);
admin.post("/organizations/:id/status", organizations.setStatus);
admin.get("/batches", donations.listAll);
admin.get("/batches/:id/coordination", donations.coordination);
admin.post("/batches/:id/acceptance", donations.recordAcceptance);
admin.post("/batches/:id/backup", donations.startBackup);
admin.post("/batches/:id/clear-hold", donations.clearHold);
admin.post("/claims/:id/release", donations.adminRelease);
router.use("/admin", admin);

router.use((_req, res) => {
  res.status(404).json({ error: "المسار غير موجود." });
});

export default router;
