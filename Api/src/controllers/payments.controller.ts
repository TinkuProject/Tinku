import { Request, Response } from "express";
import { PaymentsService } from "../services/payments.service";
import { PaymentsDAO } from "../dao/payments.dao";
import {
  createPaymentSchema, paymentIdSchema,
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

export class PaymentsController {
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
      const paymentRequest = req.body.payment_request === undefined ? undefined
        : createPaymentRequestSchema.parse({ ...req.body.payment_request, paymentId: 1 });
      if (paymentRequest && paymentRequest.type !== input.type) {
        throw new AppError("Invalid payment type", 400);
      }
      if (paymentRequest && (!Array.isArray(req.files) || req.files.length !== 1)) {
        throw new AppError("Payment proof is required", 400);
      }

      const service = this.getService(req);
      const result = await createEntityWithMedia(req, "payment", { ...input, paymentRequest },
        () => service.create(input, userId), "payment", async payment => {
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
      const result = await service.softDelete(input, userId);

      res.status(200).json(result);
    } catch (err) {
      return handleError(res, err);
    }
  };
}
