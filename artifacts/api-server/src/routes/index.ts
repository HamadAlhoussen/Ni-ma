import { Router, type IRouter } from "express";
import * as auth from "../controllers/auth";
import * as dashboards from "../controllers/dashboards";
import * as notifications from "../controllers/notifications";
import * as organizations from "../controllers/organizations";
import { requireUser, requireVerified } from "../middlewares/auth";
import healthRouter from "./health";

const router: IRouter = Router();

router.use(healthRouter);
router.get("/public/landing", dashboards.getLanding);

router.get("/auth/session", auth.getSession);
router.post("/auth/login", auth.login);
router.post("/auth/logout", auth.logout);

router.get("/donor/dashboard", requireUser("donor"), requireVerified, dashboards.getDonorDashboard);
router.get("/charity/dashboard", requireUser("charity"), requireVerified, dashboards.getCharityDashboard);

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
router.use("/admin", admin);

router.use((_req, res) => {
  res.status(404).json({ error: "المسار غير موجود." });
});

export default router;
