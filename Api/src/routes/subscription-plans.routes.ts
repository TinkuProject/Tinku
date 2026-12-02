import { Router } from "express";
import { entityCreateUpload } from "../middlewares/entity-create-upload.middleware";
import { SubscriptionPlansController } from "../controllers/subscription-plans.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { roleMiddleware } from "../middlewares/role.middleware";
import { publicCache } from "../middlewares/cache-control.middleware";

const router = Router();
const controller = new SubscriptionPlansController();

router.get("/", publicCache(300), controller.getAll);
router.get("/:id", publicCache(300), controller.getById);

router.use(authMiddleware);
router.use(roleMiddleware(["admin", "master"]));

router.get("/admin/all", controller.getAllForAdmin);
router.post("/", ...entityCreateUpload, controller.create);
router.patch("/:id", controller.update);
router.patch("/:id/archive", controller.softDelete);

export default router;
