import { createHash, randomBytes, randomUUID } from "node:crypto";
import { query, withTransaction } from "../config/database.config";
import { UPLOAD_POLICY } from "../generated/media-policy";
import { Actor, isPrivileged } from "../helper/role.helper";
import { AppError } from "../utils/AppError";
import { processFile } from "../utils/fileProcessor";
import { StorageService } from "./storage.service";

export type OrderReadyScope = "seller" | "warehouse" | "admin";

/** The photo, readiness and notification commit together; pickup settlement is separate. */
export async function prepareOrderForPickup(
  id: number, actor: Actor, scope: OrderReadyScope, files: Express.Multer.File[] = []
) {
  const uploaded: string[] = [];
  try {
    return await withTransaction(async () => {
      const result = await query(
        `SELECT mo.*, w.owner_id AS warehouse_owner_id,
           EXISTS (SELECT 1 FROM marketplace_order_items oi WHERE oi.order_id = mo.id)
           AND NOT EXISTS (
             SELECT 1 FROM marketplace_order_items oi JOIN businesses b ON b.id = oi.business_id
             WHERE oi.order_id = mo.id AND b.owner_id IS DISTINCT FROM $2::uuid
           ) AS owns_sale
         FROM marketplace_orders mo LEFT JOIN warehouses w ON w.id = mo.warehouse_id
         WHERE mo.id = $1 FOR UPDATE OF mo`, [id, actor.id]
      );
      const order = result.rows[0];
      if (!order) throw new AppError("Marketplace order not found", 404);
      const authorized = scope === "admin" ? isPrivileged(actor.role)
        : scope === "warehouse" ? order.fulfillment === "warehouse_delivery" && order.warehouse_owner_id === actor.id
        : order.fulfillment === "pickup" && order.owns_sale;
      if (!authorized) throw new AppError("Forbidden", 403);
      const allowed = scope === "seller" ? ["preparing", "ready_for_pickup"]
        : ["paid", "preparing", "in_delivery", "ready_for_pickup"];
      if (!allowed.includes(order.status) || (order.status === "ready_for_pickup" &&
          (!order.pickup_expires_at || new Date(order.pickup_expires_at).getTime() <= Date.now()))) {
        throw new AppError("Marketplace order cannot transition to this status", 409);
      }
      if (files.length > UPLOAD_POLICY.contexts.marketplace_order_evidence.maxFiles) {
        throw new AppError("Only one condition photo is allowed", 400);
      }
      let photo: Awaited<ReturnType<typeof processFile>> | undefined;
      let hash: string | undefined;
      if (files[0]) {
        photo = await processFile(files[0]);
        if (photo.type !== "image") throw new AppError("Condition evidence must be an image", 400);
        hash = createHash("sha256").update(photo.buffer).digest("hex");
        if (order.condition_photo_url && hash !== order.condition_photo_sha256) {
          throw new AppError("The recorded condition photo cannot be replaced", 409);
        }
      }
      if (UPLOAD_POLICY.contexts.marketplace_order_evidence.requiredForReady && !photo && !order.condition_photo_url) {
        throw new AppError("Condition photo is required", 400);
      }
      if (photo && !order.condition_photo_url) {
        const path = `marketplace-order/${id}/condition-${randomUUID()}.${photo.extension}`;
        uploaded.push(path);
        const url = await StorageService.uploadFile({
          filePath: path, buffer: photo.buffer, contentType: photo.contentType, isPublic: false,
        });
        await query(
          `UPDATE marketplace_orders SET condition_photo_url = $2, condition_photo_sha256 = $3,
             condition_photo_uploaded_by = $4, condition_photo_uploaded_at = CURRENT_TIMESTAMP
           WHERE id = $1`, [id, url, hash, actor.id]
        );
      }
      // Retries may attach the same photo, but must not extend the collection deadline.
      const updated = await query(
        `UPDATE marketplace_orders SET status = 'ready_for_pickup',
           pickup_code = COALESCE(NULLIF(pickup_code, ''), $2),
           pickup_expires_at = CASE WHEN status = 'ready_for_pickup' THEN pickup_expires_at
             ELSE CURRENT_TIMESTAMP + GREATEST(COALESCE(
               (SELECT value::int FROM system_config WHERE key = 'marketplace_pickup_expiration_days'), 7), 1) * INTERVAL '1 day' END,
           updated_at = CASE WHEN status = 'ready_for_pickup' THEN updated_at ELSE CURRENT_TIMESTAMP END
         WHERE id = $1 RETURNING *`, [id, `TK-${randomBytes(8).toString("hex").toUpperCase()}`]
      );
      if (order.status !== "ready_for_pickup") {
        await query(
          `INSERT INTO notifications (user_id, sender_id, title, message, type, entity_type, entity_id, route)
           VALUES ($1, $2, 'Pedido listo para retirar',
             'Tu pedido #' || $3::text || ' está listo para retirar. Ya puedes ver tu código y QR.',
             'marketplace_order', 'marketplace_order', $3::bigint, '/myMarketplaceOrders')`,
          [order.buyer_id, actor.id, id]
        );
      }
      return updated.rows[0];
    });
  } catch (error) {
    const cleanup = await Promise.allSettled(uploaded.map(path => StorageService.deleteFile(path)));
    cleanup.forEach((result, index) => {
      if (result.status === "rejected") console.error("Could not clean up order condition photo", { path: uploaded[index] });
    });
    throw error;
  }
}
