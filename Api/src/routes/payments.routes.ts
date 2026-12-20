import { Router } from "express";
import { entityCreateUpload } from "../middlewares/entity-create-upload.middleware";
import { PaymentsController } from "../controllers/payments.controller";
import { authMiddleware } from "../middlewares/auth.middleware";

const router = Router();
const controller = new PaymentsController();

// AUTH REQUIRED
router.use(authMiddleware);

router.post("/", ...entityCreateUpload, controller.create);
router.get("/me", controller.getMine);
router.get("/quote", controller.quote);
router.get("/attempt/:key", controller.recoverAttempt);
router.get("/:id", controller.getById);
router.patch("/:id", controller.softDelete); 

export default router;
