import { RequestHandler } from "express";
import multer from "multer";
import { UPLOAD_POLICY } from "../generated/media-policy";
import { AppError } from "../utils/AppError";

const evidence = UPLOAD_POLICY.contexts.marketplace_order_evidence;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: UPLOAD_POLICY.image.maxUploadBytes,
    files: evidence.maxFiles,
    fields: UPLOAD_POLICY.multipartFields,
    fieldSize: UPLOAD_POLICY.multipartFieldBytes,
    parts: evidence.maxFiles + UPLOAD_POLICY.multipartFields,
  },
});

export const orderConditionUpload: RequestHandler[] = [
  (req, _res, next) => {
    const max = UPLOAD_POLICY.image.maxUploadBytes + UPLOAD_POLICY.multipartFieldBytes;
    next(Number(req.headers["content-length"]) > max ? new AppError("Condition photo is too large", 413) : undefined);
  },
  upload.array("files", evidence.maxFiles),
  (req, _res, next) => {
    if (!req.is("multipart/form-data")) return next();
    try {
      const data = JSON.parse(req.body?.data ?? "{}");
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid data");
      req.body = data;
      next();
    } catch {
      next(new AppError("Invalid multipart data", 400));
    }
  },
];
