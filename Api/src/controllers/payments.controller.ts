import { Request, Response } from "express";
import { PaymentsService } from "../services/payments.service";
import { PaymentsDAO } from "../dao/payments.dao";
import {
  createPaymentSchema, paymentIdSchema, paymentQuoteSchema,
} from "../validation/payments.validation";
import { handleError } from "../utils/handleError";
import { getUserClientFromRequest, supabaseAdmin } from "../config/supabase-client.config";
import { OwnershipService } from "../services/ownership.service";
import { createEntityWithMedia } from "../services/entity-creation.service";
import { createPaymentRequestSchema } from "../validation/payment-requests.validation";
import { PaymentRequestService } from "../services/payment-requests.service";
import { PaymentRequestDAO } from "../dao/payment-requests.dao";
import { MediaDAO } from "../dao/media.dao";
import { NotificationsDAO } from "../dao/notifications.dao";
import { NotificationsService } from "../services/notifications.service";
import { AppError } from "../utils/AppError";
import { createStripeService } from "../services/finance/create-stripe-service";
import { PricingService } from "../services/finance/pricing.service";
import { UPLOAD_POLICY } from "../config/media.config";
import { query } from "../config/database.config";
import { z } from "zod";

export class PaymentsController {
  recoverAttempt = async (req: Request, res: Response): Promise<void> => {
    try {
      const key = z.string().uuid().parse(req.params.key);
      const result = await query(`SELECT p.* FROM payments p WHERE p.user_id=$1 AND
        (p.stripe_client_request_id=$2 OR p.id IN (SELECT (response->>'id')::bigint
          FROM entity_creation_requests WHERE user_id=$1 AND scope='payment' AND request_key=$2::uuid))
        ORDER BY p.id DESC LIMIT 1`, [req.user!.id, key]);
      res.setHeader("Cache-Control", "private, no-store");
      if (!result.rows[0]) { res.status(204).send(); return; }
      res.json(result.rows[0]);
    } catch (err) { handleError(res, err, req); }
  };
  quote = async (req: Request, res: Response): Promise<void> => {
    try {
      const input = paymentQuoteSchema.parse(req.query);
      res.setHeader("Cache-Control", "private, no-store");
      res.json(await new PricingService().quote(input.type, input.targetId));
    } catch (err) {
      handleError(res, err);
    }
  };

  private getService(req: Request): PaymentsService {
    const db = getUserClientFromRequest(req);
    const dao = new PaymentsDAO(db);

    return new PaymentsService(dao);
  }

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) throw new Error("Unauthorized");

      const input = createPaymentSchema.parse(req.body);
      if (req.body.checkout_user_id !== undefined && z.string().uuid().parse(req.body.checkout_user_id) !== userId) {
        throw new AppError("La cuenta cambió durante el pago. Vuelve a iniciar la operación con tu cuenta.", 403);
      }
      const paymentRequest = req.body.payment_request === undefined ? undefined
        : createPaymentRequestSchema.parse({ ...req.body.payment_request, paymentId: 1 });
      if (paymentRequest && paymentRequest.type !== input.type) {
        throw new AppError("Invalid payment type", 400);
      }
      if (paymentRequest && (!Array.isArray(req.files) ||
          req.files.length < UPLOAD_POLICY.contexts.payment.minFiles ||
          req.files.length > UPLOAD_POLICY.contexts.payment.maxFiles)) {
        throw new AppError("Payment proof is required", 400);
      }

      const service = this.getService(req);
      const result = await createEntityWithMedia(req, "payment", { ...input, paymentRequest },
        () => service.create(input, userId, paymentRequest?.targetId), "payment", async payment => {
          if (!paymentRequest) return;
          const db = getUserClientFromRequest(req);
          const requestService = new PaymentRequestService(
            new PaymentRequestDAO(db), new PaymentsDAO(db), new MediaDAO(db), db,
            new NotificationsService(new NotificationsDAO(supabaseAdmin))
          );
          await requestService.create(userId, { ...paymentRequest, paymentId: payment.id });
        });

      res.status(201).json(result);
    } catch (err) {
      return handleError(res, err);
    }
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    try {
      const input = paymentIdSchema.parse(req.params);
      await new OwnershipService(supabaseAdmin).validate(
        "payment",
        input.id,
        req.user!
      );

      const service = this.getService(req);
      const payment = await service.getById(input);

      res.json(payment);
    } catch (err) {
      return handleError(res, err);
    }
  };

  getMine = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) throw new Error("Unauthorized");

      const service = this.getService(req);
      const result = await service.getByUser(userId);

      res.json(result);
    } catch (err) {
      return handleError(res, err);
    }
  };

  softDelete = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) throw new Error("Unauthorized");

      const input = paymentIdSchema.parse(req.params);

      const service = this.getService(req);
      const result = await service.softDelete(input, userId, async (ownerId, reference) => {
        const cancelled = await createStripeService().cancelPaymentIntent(ownerId, reference);
        if (!cancelled.payment) throw new AppError("Payment not found", 404);
        return cancelled.payment;
      });

      res.status(200).json(result);
    } catch (err) {
      return handleError(res, err);
    }
  };
}
