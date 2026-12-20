import { Request } from "express";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { query, withTransaction } from "../config/database.config";
import { MAX_MEDIA_FILES, MAX_UPLOAD_TOTAL_SIZE, UPLOAD_POLICY } from "../config/media.config";
import { supabaseAdmin } from "../config/supabase-client.config";
import { MediaEntityType } from "../constants/enums.constants";
import { MediaDAO } from "../dao/media.dao";
import { ProcessedFile } from "../types/media.type";
import { AppError } from "../utils/AppError";
import { processFile } from "../utils/fileProcessor";
import { createOpeningHourSchema } from "../validation/opening-hours.validation";
import { createSocialLinkSchema } from "../validation/social-links.validation";
import { tagCreateSchema } from "../validation/tags.validation";
import { MediaService } from "./media.service";
import { StorageService } from "./storage.service";

type CreationEntity = "business" | "event" | "product" | "discount" | "certification" | "tourist_place"
  | "category" | "transport_line" | "charging_point" | "coin_package" | "subscription" | "review" | "payment";

export async function prepareMediaFiles(files: Express.Multer.File[]): Promise<ProcessedFile[]> {
  if (files.length > MAX_MEDIA_FILES) throw new AppError("Too many files for this entity", 400);
  if (files.reduce((size, file) => size + file.size, 0) > MAX_UPLOAD_TOTAL_SIZE) {
    throw new AppError("Upload total size is too large", 413);
  }
  // Validate every file before uploading any of them.
  const result: ProcessedFile[] = [];
  for (const file of files) result.push(await processFile(file));
  return result;
}

export async function cleanupUploadedFiles(paths: string[]): Promise<void> {
  const results = await Promise.allSettled(paths.map(path => StorageService.deleteFile(path)));
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error("Could not clean up failed upload", { path: paths[index], error: result.reason });
    }
  });
}

export async function persistMediaFiles(
  entityType: MediaEntityType,
  entityId: number | string,
  files: ProcessedFile[],
  uploadedPaths: string[],
  persistMedia = true
) {
  if (entityType === "payment" && files.some(file => file.type === "video")) {
    throw new AppError("Payment proof must be an image or PDF", 400);
  }
  if (entityType === "payment" && files.length === 1) {
    const payment = (await query("SELECT status, proof_sha256 FROM payments WHERE id=$1 FOR UPDATE", [entityId])).rows[0];
    if (!payment || payment.status !== "pending") throw new AppError("Payment must be pending", 409);
    const proofHash = createHash("sha256").update(files[0]!.buffer).digest("hex");
    if (payment.proof_sha256 && payment.proof_sha256 !== proofHash) {
      throw new AppError("El pago ya tiene un comprobante. Cancélalo antes de presentar otro.", 409);
    }
    await query("UPDATE payments SET proof_sha256=$2 WHERE id=$1", [entityId, proofHash]);
  }
  const media = new MediaService(new MediaDAO(supabaseAdmin));
  const result = [];
  for (const [index, file] of files.entries()) {
    const path = StorageService.generateFilePath(entityType, entityId, `${randomUUID()}.${file.extension}`);
    // A timeout can arrive after the object has reached storage.
    uploadedPaths.push(path);
    const url = await StorageService.uploadFile({
      filePath: path, buffer: file.buffer, contentType: file.contentType,
      isPublic: entityType !== "payment",
    });
    const entry = { url, type: file.type, is_primary: index === 0 };
    if (persistMedia) {
      const identity = entityType === "user"
        ? { entity_type: entityType, entity_id: String(entityId) }
        : { entity_type: entityType, entity_id: Number(entityId) };
      await media.create({ ...entry, ...identity, display_order: index });
    }
    result.push(entry);
  }
  return result;
}

const detailsSchema = z.object({
  hours: z.array(z.record(z.string(), z.unknown())).max(21).optional(),
  socials: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
  tags: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  tag_ids: z.array(z.number().int().positive()).max(30).optional(),
}).strict();

function parseDetails(type: CreationEntity, input: unknown) {
  const details = detailsSchema.parse(input ?? {});
  if ((details.hours && type !== "business" && type !== "tourist_place") ||
      (details.socials && type !== "business") ||
      ((details.tags || details.tag_ids) && type !== "tourist_place")) {
    throw new AppError("Invalid creation details", 400);
  }
  return {
    hours: (details.hours ?? []).map(hour => createOpeningHourSchema.parse({
      ...hour, entity_type: type, entity_id: 1,
    })),
    socials: (details.socials ?? []).map(social => createSocialLinkSchema.parse({
      ...social, business_id: 1,
    })),
    tags: [...new Set(details.tags ?? [])].map(name => tagCreateSchema.parse({ name })),
    tagIds: [...new Set(details.tag_ids ?? [])],
  };
}

function canonical(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => [key, canonical(item)]));
  }
  return value;
}

export async function createEntityWithMedia<T extends { id: number }>(
  req: Request,
  type: CreationEntity,
  input: unknown,
  create: () => Promise<T>,
  scope: string = type,
  afterMedia?: (entity: T) => Promise<void>
): Promise<T> {
  if (!req.user) throw new AppError("Unauthorized", 401);
  const rawFiles = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (type === "payment" && rawFiles.length > UPLOAD_POLICY.contexts.payment.maxFiles) {
    throw new AppError("Only one payment proof is allowed", 400);
  }
  const details = parseDetails(type, req.body?.creation_details);
  const key = req.get("Idempotency-Key");
  if (key) z.string().uuid().parse(key);
  const hash = createHash("sha256").update(JSON.stringify(canonical({ input, details })));
  for (const file of rawFiles) hash.update(createHash("sha256").update(file.buffer).digest());
  const fingerprint = hash.digest("hex");
  const files = await prepareMediaFiles(rawFiles);
  if (type === "payment" && files.some(file => file.type === "video")) {
    throw new AppError("Payment proof must be an image or PDF", 400);
  }
  const uploadedPaths: string[] = [];
  try {
    return await withTransaction(async () => {
      if (key) {
        const reserved = await query(
          `INSERT INTO entity_creation_requests(user_id, scope, request_key, request_hash)
           VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING request_key`,
          [req.user!.id, scope, key, fingerprint]
        );
        if (!reserved.rowCount) {
          const previous = (await query(
            "SELECT request_hash, response FROM entity_creation_requests WHERE user_id=$1 AND scope=$2 AND request_key=$3",
            [req.user!.id, scope, key]
          )).rows[0];
          if (previous.request_hash !== fingerprint) throw new AppError("Creation key reused with different data", 409);
          return previous.response as T;
        }
      }
      const entity = await create();
      await persistMediaFiles(type, entity.id, files, uploadedPaths);
      for (const hour of details.hours) {
        const { entity_id, ...rest } = hour;
        const result = await supabaseAdmin.from("opening_hours").insert({ ...rest, entity_id: entity.id });
        if (result.error) throw result.error;
      }
      for (const social of details.socials) {
        const result = await supabaseAdmin.from("social_links").insert({ ...social, business_id: entity.id });
        if (result.error) throw result.error;
      }
      for (const tag of details.tags) {
        const result = await query(
          "INSERT INTO tags(name, status) VALUES ($1, 'active') ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id",
          [tag.name]
        );
        const relation = await supabaseAdmin.from("tourist_place_tags").insert({ tourist_place_id: entity.id, tag_id: result.rows[0].id });
        if (relation.error) throw relation.error;
      }
      for (const tagId of details.tagIds) {
        const relation = await supabaseAdmin.from("tourist_place_tags").upsert(
          { tourist_place_id: entity.id, tag_id: tagId }, { onConflict: "tourist_place_id,tag_id" }
        );
        if (relation.error) throw relation.error;
      }
      if (afterMedia) await afterMedia(entity);
      if (key) {
        await query(
          "UPDATE entity_creation_requests SET response=$4::jsonb WHERE user_id=$1 AND scope=$2 AND request_key=$3",
          [req.user!.id, scope, key, JSON.stringify(entity)]
        );
      }
      return entity;
    });
  } catch (error) {
    await cleanupUploadedFiles(uploadedPaths);
    throw error;
  }
}
