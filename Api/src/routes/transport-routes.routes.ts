import { Router } from "express";
import { TransportRoutesController } from "../controllers/transport-routes.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { roleMiddleware } from "../middlewares/role.middleware";

const router = Router();
const controller = new TransportRoutesController();

// público
router.get("/lines", controller.getByLines);
router.get("/line/:lineId", controller.getByLine);
router.get("/line/:lineId/:direction", controller.getByLineAndDirection);

// protegido
router.use(authMiddleware);
router.use(roleMiddleware(["admin", "master"]));

router.get("/admin/line/:lineId", controller.getAdminByLine);
router.get("/admin/line/:lineId/:direction", controller.getAdminByLineAndDirection);
router.post("/", controller.create);
router.post("/bulk", controller.createBulk);
router.patch("/:id/order", controller.move);
router.delete("/:id", controller.delete);

export default router;
