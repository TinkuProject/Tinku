import { Router } from "express";
import multer from "multer";
import { UsersController } from "../controllers/users.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { roleMiddleware } from "../middlewares/role.middleware";

const controller = new UsersController();
const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      callback(new Error("Invalid profile image type"));
      return;
    }
    callback(null, true);
  },
});

router.get("/batch", controller.getByIds);

router.use(authMiddleware);

router.get("/me/profile-picture", controller.getProfilePicture);
router.post(
  "/me/profile-picture",
  upload.single("file"),
  controller.updateProfilePicture
);
router.put("/me", controller.updateMe);

// acciones administrativas
router.use(roleMiddleware(["admin", "master"]));

router.get("/", controller.getAll);
router.post("/", controller.create);
router.get("/:id", controller.getById);
router.put("/:id", controller.update);
router.delete("/:id", controller.delete);

export default router;
