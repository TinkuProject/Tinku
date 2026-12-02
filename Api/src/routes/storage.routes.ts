import express from "express";
import { StorageController } from "../controllers/storage.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { MAX_MEDIA_FILES } from "../config/media.config";
import { checkUploadLength, mediaUpload } from "../middlewares/entity-create-upload.middleware";

const router = express.Router();

// =========================
// MULTER CONFIG (MEMORY)
// =========================

// POST /storage/upload
//
// Headers:
// Authorization: Bearer <access_token>
//
// Body: form-data
// - entityType: string (ej: "business", "event")
// - entityId: number
// - files: file[]
//
// Ejemplo:
// entityType: business
// entityId: 12
// files: [file1, file2]
//

router.use(authMiddleware);

router.post("/upload",
  checkUploadLength,
  mediaUpload.array("files", MAX_MEDIA_FILES),
  (req, res, next) => {
    if (!req.files || (req.files as Express.Multer.File[]).length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }
    next();
  },
  StorageController.upload
);

// DELETE /storage/delete
//
// Headers:
// Authorization: Bearer <access_token>
//
// Body (JSON):
// {
//   "mediaId": 123
// }
//
router.delete("/delete", StorageController.delete);

router.delete("/entity", StorageController.deleteByEntity);

export default router;
