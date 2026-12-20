import { ReviewEntityType } from "../constants/enums.constants";
import { ReviewsDAO } from "../dao/reviews.dao";
import { Review } from "../dto/review.dto";
import { ReviewCreateInput, ReviewUpdateInput } from "../validation/reviews.validation";
import { AppError } from "../utils/AppError";
import { query, withTransaction } from "../config/database.config";
import { NotificationsService } from "./notifications.service";
import {
  Actor,
  assertDirectOwner,
  assertOwnershipAccess,
  isPrivileged,
} from "../helper/role.helper";

export class ReviewsService {
  constructor(
    private dao: ReviewsDAO,
    private notificationsService?: NotificationsService
  ) {}

  async create(
    userId: string,
    data: ReviewCreateInput
  ): Promise<Review> {
    const existing = await this.dao.findExisting(
      userId,
      data.entity_type,
      data.entity_id
    );

    if (existing) {
      throw new Error("User already reviewed this entity");
    }

    await this.validateEventReviewPermission(
      userId,
      data.entity_type,
      data.entity_id
    );

    await this.validateBusinessReviewer(userId, data.entity_type, data.entity_id);

    const review = await this.dao.create(userId, data);
    await this.notifyOwnerAboutReview(userId, review);

    return review;
  }

  getAll(): Promise<Review[]> {
    return this.dao.getAll();
  }

  async report(id: number, actor: Actor, reason: string) {
    const review = await this.getById(id);
    if (review.user_id === actor.id) throw new AppError("No puedes denunciar tu propia reseña", 403);
    if (review.status === "hidden") throw new AppError("Review not found", 404);
    const result = await query(`INSERT INTO review_reports(review_id, reporter_id, reason)
      VALUES ($1,$2,$3) ON CONFLICT(review_id, reporter_id) DO NOTHING RETURNING id`, [id, actor.id, reason]);
    // A report never removes a rating automatically: that would allow ranking abuse.
    return { registered: true, created: result.rowCount === 1 };
  }

  async moderationQueue(actor: Actor, limit = 50, offset = 0) {
    if (!isPrivileged(actor.role)) throw new AppError("Forbidden", 403);
    const result = await query(`SELECT r.*, COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id', rp.id, 'reason', rp.reason, 'created_at', rp.created_at) ORDER BY rp.id)
      FROM review_reports rp WHERE rp.review_id=r.id AND rp.resolved_at IS NULL), '[]'::jsonb) AS reports
      FROM reviews r WHERE r.status IN ('reported', 'hidden') OR EXISTS
        (SELECT 1 FROM review_reports rp WHERE rp.review_id=r.id AND rp.resolved_at IS NULL)
      ORDER BY EXISTS (SELECT 1 FROM review_reports rp WHERE rp.review_id=r.id AND rp.resolved_at IS NULL) DESC,
        (r.status='reported') DESC, r.created_at DESC, r.id DESC LIMIT $1 OFFSET $2`, [limit, offset]);
    return result.rows;
  }

  async moderate(id: number, actor: Actor, status: "visible" | "hidden", reason: string) {
    if (!isPrivileged(actor.role)) throw new AppError("Forbidden", 403);
    return withTransaction(async () => {
      const before = (await query("SELECT * FROM reviews WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!before) throw new AppError("Review not found", 404);
      const result = await this.dao.updateStatus(id, { status });
      await query(`UPDATE review_reports SET resolved_at=NOW(), resolved_by=$2, resolution=$3
        WHERE review_id=$1 AND resolved_at IS NULL`, [id, actor.id, reason]);
      await query("SELECT write_audit_log($1, 'review_moderated', 'review', $2, $3::jsonb)",
        [actor.id, id, JSON.stringify({ previous_status: before.status, status, reason })]);
      return result;
    });
  }

  async getById(id: number): Promise<Review> {
    const review = await this.dao.getById(id);

    if (!review) {
      throw new Error("Review not found");
    }

    return review;
  }

  getByEntity(
    entityType: ReviewEntityType,
    entityId: number
  ): Promise<Review[]> {
    return this.dao.getByEntity(entityType, entityId);
  }

  async getByEntities(
    entityType: ReviewEntityType,
    entityIds: number[]
  ): Promise<Record<number, Review[]>> {
    return this.dao.getByEntities(entityType, entityIds);
  }

  getByUser(userId: string): Promise<Review[]> {
    return this.dao.getByUser(userId);
  }

  getManagedByOwner(actor: Actor): Promise<Review[]> {
    return this.dao.getManagedByOwner(actor.id, actor.role);
  }

  async reply(id: number, actor: Actor, reply: string): Promise<Review> {
    const existing = await this.dao.getById(id);

    if (!existing) {
      throw new Error("Review not found");
    }

    const ownerId = await this.dao.getOwnerIdForReview(id);
    assertOwnershipAccess(ownerId, actor, "Review target not found");

    if (existing.user_id === actor.id) {
      throw new Error("Cannot reply to your own review");
    }

    const updated = await this.dao.reply(id, actor.id, reply);
    await this.notifyReviewerAboutReply(actor.id, updated);

    return updated;
  }

  private async notifyOwnerAboutReview(
    reviewerId: string,
    review: Review
  ): Promise<void> {
    if (!this.notificationsService) return;

    try {
      const target = await this.dao.getNotificationTargetForEntity(
        review.entity_type,
        review.entity_id
      );

      if (!target?.owner_id || target.owner_id === reviewerId) return;

      const entityName = target.entity_name ?? "tu publicación";
      const targetLabel = this.labelForTarget(target.entity_kind);

      await this.notificationsService.create({
        user_id: target.owner_id,
        sender_id: reviewerId,
        title: `Nueva reseña en tu ${targetLabel}`,
        message: `Recibiste una nueva reseña en "${entityName}".`,
        type: "review",
        entity_type: target.entity_kind,
        entity_id: target.entity_id,
        route: "/manageReviews",
        read: false,
      });
    } catch (err) {
      console.warn("Could not notify review owner", err);
    }
  }

  private async notifyReviewerAboutReply(
    actorId: string,
    review: Review
  ): Promise<void> {
    if (!this.notificationsService) return;

    try {
      const target = await this.dao.getNotificationTargetForReview(review.id);
      const reviewerId = target?.reviewer_user_id ?? review.user_id;

      if (!reviewerId || reviewerId === actorId) return;

      const entityName = target?.entity_name ?? "tu reseña";

      await this.notificationsService.create({
        user_id: reviewerId,
        sender_id: actorId,
        title: "Respondieron tu reseña",
        message: `Recibiste una respuesta a tu reseña en "${entityName}".`,
        type: "review",
        entity_type: target?.entity_kind ?? null,
        entity_id: target?.entity_id ?? null,
        route: "/notifications",
        read: false,
      });
    } catch (err) {
      console.warn("Could not notify review reply", err);
    }
  }

  private labelForTarget(kind?: string | null): string {
    switch (kind) {
      case "event":
        return "evento";
      case "product":
        return "producto";
      case "tourist_place":
        return "lugar turístico";
      case "service":
        return "servicio";
      default:
        return "negocio";
    }
  }

  async update(
    id: number,
    userId: string,
    data: ReviewUpdateInput
  ): Promise<Review> {
    const existing = await this.dao.getById(id);

    if (!existing) {
      throw new Error("Review not found");
    }

    assertDirectOwner(existing.user_id, userId, "Review not found");

    await this.validateBusinessReviewer(userId, existing.entity_type, existing.entity_id);

    await this.validateEventReviewPermission(
      userId,
      existing.entity_type,
      existing.entity_id
    );

    return this.dao.update(id, data);
  }

  private async validateBusinessReviewer(
    userId: string,
    entityType: ReviewEntityType,
    entityId: number
  ): Promise<void> {
    if (entityType !== "business") return;
    const target = await this.dao.getNotificationTargetForEntity(entityType, entityId);
    if (!target) throw new AppError("Business not found", 404);
    if (target.owner_id === userId) {
      throw new AppError("No puedes reseñar tu propio negocio", 403);
    }
  }

  private async validateEventReviewPermission(
    userId: string,
    entityType: ReviewEntityType,
    entityId: number
  ): Promise<void> {
    if (entityType !== "event") return;

    const hasReservation = await this.dao.hasConfirmedEventReservation(
      userId,
      entityId
    );

    if (!hasReservation) {
      throw new Error("Only confirmed event attendees can review this event");
    }
  }

  async softDelete(id: number, actor: Actor): Promise<Review> {
    const existing = await this.dao.getById(id);

    if (!existing) {
      throw new Error("Review not found");
    }

    assertOwnershipAccess(existing.user_id, actor, "Review not found");

    return this.dao.softDelete(id);
  }
}
