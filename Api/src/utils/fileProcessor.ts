import sharp from "sharp";
import { MEDIA_RULES, UPLOAD_POLICY } from "../config/media.config";
import { MediaType } from "../constants/enums.constants";
import { ProcessedFile } from "../types/media.type";
import { AppError } from "./AppError";

export const processFile = async (
  file: Express.Multer.File
): Promise<ProcessedFile> => {
  if (!file || !file.buffer) {
    throw new AppError("Invalid file", 400);
  }

  const { fileTypeFromBuffer } = await import("file-type");

  const detected = await fileTypeFromBuffer(file.buffer);

  if (!detected) {
    throw new AppError("Cannot detect file type", 400);
  }

  const mime = detected.mime;

  const entry = Object.entries(MEDIA_RULES).find(([_, rule]) =>
    rule.mimeTypes.includes(mime)
  );

  if (!entry) {
    throw new AppError(`Unsupported file type: ${mime}`, 400);
  }

  const [mediaType, rule] = entry as [
    MediaType,
    (typeof MEDIA_RULES)[MediaType]
  ];

  if (file.size > rule.maxSize) {
    throw new AppError(`File too large for type ${mediaType}`, 413);
  }

  // =========================
  // IMAGE
  // =========================
  if (mediaType === "image" && rule.process) {
    const metadata = await sharp(file.buffer).metadata();

    if (
      (metadata.width && metadata.width > UPLOAD_POLICY.image.maxInputDimension) ||
      (metadata.height && metadata.height > UPLOAD_POLICY.image.maxInputDimension)
    ) {
      throw new AppError("Image dimensions too large", 400);
    }

    const buffer = await sharp(file.buffer)
      .rotate()
      .resize({
        width: UPLOAD_POLICY.image.outputDimension,
        height: UPLOAD_POLICY.image.outputDimension,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: UPLOAD_POLICY.image.serverWebpQuality })
      .toBuffer();

    return {
      buffer,
      extension: "webp",
      contentType: "image/webp",
      type: "image",
    };
  }

  // =========================
  // VIDEO / FILE
  // =========================
  return {
    buffer: file.buffer,
    extension: detected.ext,
    contentType: mime,
    type: mediaType,
  };
};
