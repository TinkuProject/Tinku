import { RequestHandler } from "express";
import multer from "multer";
import { MAX_MEDIA_FILES, MAX_UPLOAD_TOTAL_SIZE, MEDIA_RULES, UPLOAD_POLICY } from "../config/media.config";
import { AppError } from "../utils/AppError";

export const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(...Object.values(MEDIA_RULES).map(rule => rule.maxSize)),
    files: MAX_MEDIA_FILES,
    fields: UPLOAD_POLICY.multipartFields,
    fieldSize: UPLOAD_POLICY.multipartFieldBytes,
    parts: MAX_MEDIA_FILES + UPLOAD_POLICY.multipartFields,
  },
});

export const checkUploadLength: RequestHandler = (req, _res, next) => {
  const length = Number(req.headers["content-length"]);
  next(length > MAX_UPLOAD_TOTAL_SIZE + UPLOAD_POLICY.multipartFieldBytes
    ? new AppError("Upload total size is too large", 413)
    : undefined);
};

// JSON consumers retain the existing contract; multipart sends JSON in `data`.
export const entityCreateUpload: RequestHandler[] = [
  checkUploadLength,
  mediaUpload.array("files", MAX_MEDIA_FILES),
  (req, _res, next) => {
    if (!req.is("multipart/form-data")) return next();
    try {
      const body = JSON.parse(req.body?.data);
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error("Invalid data");
      }
      req.body = body;
      next();
    } catch {
      next(new AppError("Invalid multipart data", 400));
    }
  },
];
