import Stripe from "stripe";
import { PoolClient } from "pg";
import { dbPool, query } from "../config/database.config";
import { DbClient } from "../types/db-client";
import { PaymentsDAO } from "../dao/payments.dao";
import { Payment } from "../dto/payment.dto";
import { PaymentRequestDAO } from "../dao/payment-requests.dao";
import { NotificationsService } from "./notifications.service";
import { CreateStripePaymentIntentInput } from "../validation/stripe.validation";
import {
  getStripeClient,
  stripeSystemReviewerId,
} from "../config/stripe.config";
import { assertDirectOwner } from "../helper/role.helper";
import { AppError } from "../utils/AppError";
import { assertExpectedTerms, CommercialTerms, PricingService, toMinorUnits } from "./finance/pricing.service";
import { PaymentLifecycleService } from "./finance/payment-lifecycle.service";

type StripeTarget = {
  targetId?: number;
  amount: number;
  currency: "BOB";
  label: string;
  commercial_snapshot: CommercialTerms;
};

const STALE_PAYMENT_INTENT_MINUTES = 30;

export class StripeService {
  private readonly stripe: Stripe;

  constructor(
    private readonly db: DbClient,
    private readonly paymentsDao: PaymentsDAO,
    private readonly paymentRequestsDao: PaymentRequestDAO,
    private readonly notificationsService: NotificationsService
  ) {
    this.stripe = getStripeClient();
  }

  async createPaymentIntent(
    userId: string,
    input: CreateStripePaymentIntentInput
  ) {
    await this.assertSystemReviewer();
    await this.cancelStalePendingGatewayPayments(userId, input.type);
    const existingPayment = input.clientRequestId
      ? await this.paymentsDao.findByStripeClientRequestId(
          userId,
          input.clientRequestId
        )
      : null;

    if (existingPayment && !existingPayment.external_reference) {
      if (["cancelled", "expired", "failed", "rejected"].includes(existingPayment.status)) {
        // Initialization never exposed a client secret. Report its confirmed
        // closure so clients can retire this request identity safely.
        return {
          payment: existingPayment, paymentRequest: null,
          paymentIntentId: null, providerStatus: null, clientSecret: null,
          amount: existingPayment.amount, currency: existingPayment.currency,
        };
      }
      throw new AppError("Payment is still initializing. Retry the same purchase.", 409);
    }

    if (existingPayment?.external_reference) {
      if (existingPayment.type !== input.type ||
          (existingPayment.gateway_target_id ?? null) !== (input.targetId ?? null)) {
        throw new AppError("Idempotency key reused with different data", 409);
      }
      if (!existingPayment.commercial_snapshot && existingPayment.status === "pending") {
        existingPayment.commercial_snapshot = await new PricingService().bind(existingPayment.id, input.type, input.targetId);
      }
      const existingIntent = await this.stripe.paymentIntents.retrieve(
        existingPayment.external_reference
      );
      if (existingPayment.commercial_snapshot) assertExpectedTerms(existingPayment.commercial_snapshot, input.expected_terms);

      return this.paymentIntentResponse(
        existingPayment,
        existingIntent
      );
    }

    const target = await this.resolveTarget(input);
    assertExpectedTerms(target.commercial_snapshot, input.expected_terms);
    const payment = await this.paymentsDao.create({
      user_id: userId,
      method: "gateway",
      amount: target.amount,
      amount_minor: this.toStripeAmount(target.amount),
      currency_minor_unit: 2,
      currency: target.currency,
      type: input.type,
      description: target.label,
      external_reference: null,
      stripe_client_request_id: input.clientRequestId ?? null,
      gateway_target_id: target.targetId ?? null,
      commercial_snapshot: target.commercial_snapshot,
    });

    let intent: Stripe.PaymentIntent | null = null;

    try {
      intent = await this.stripe.paymentIntents.create(
        {
          amount: payment.amount_minor ?? this.toStripeAmount(target.amount),
          currency: target.currency.toLowerCase(),
          automatic_payment_methods: {
            enabled: true,
          },
          description: target.label,
          metadata: {
            payment_id: String(payment.id),
            user_id: userId,
            type: input.type,
            ...(target.targetId ? { target_id: String(target.targetId) } : {}),
            ...(input.clientRequestId
              ? { client_request_id: input.clientRequestId }
              : {}),
          },
        },
        { idempotencyKey: `tinku-payment-${payment.id}` }
      );

      const updatedPayment = await this.paymentsDao.update({
        id: payment.id,
        external_reference: intent.id,
      });

      if (input.type === "marketplace_order" && target.targetId) {
        await this.paymentRequestsDao.create(userId, {
          paymentId: updatedPayment.id,
          type: input.type,
          targetId: target.targetId,
        });
      }

      await this.notificationsService.createSafely({
        user_id: userId,
        title: "Pago iniciado",
        message: `Tu pago "${target.label}" fue creado con Stripe.`,
        read: false,
      });

      return this.paymentIntentResponse(updatedPayment, intent);
    } catch (err) {
      if (intent) {
        const cancelled = await this.cancelStripePaymentIntent(intent.id).catch(() => null);
        if (cancelled !== true) {
          await this.paymentsDao.update({ id: payment.id, external_reference: intent.id }).catch(() => null);
          if (cancelled === false) await this.approvePaymentIntent(await this.stripe.paymentIntents.retrieve(intent.id));
          throw err;
        }
      }

      await this.paymentsDao
        .update({
          id: payment.id,
          status: "cancelled",
          external_reference: intent?.id ?? null,
        })
        .catch(() => null);

      throw err;
    }
  }

  private paymentIntentResponse(
    payment: Payment,
    intent: Stripe.PaymentIntent
  ) {
    return {
      payment,
      paymentRequest: null,
      paymentIntentId: intent.id,
      providerStatus: String(intent.status),
      clientSecret: intent.client_secret,
      amount: payment.amount,
      currency: payment.currency,
    };
  }

  async handleWebhookEvent(event: Stripe.Event) {
    // A session lock is released by PostgreSQL if this worker crashes.
    const lock = await dbPool.connect();
    try {
      const acquired = await lock.query<{ acquired: boolean }>(
        "SELECT pg_try_advisory_lock(hashtext($1), hashtext($2)) AS acquired",
        ["stripe_webhook", event.id]
      );
      if (!acquired.rows[0]?.acquired) throw new AppError("Webhook is being processed", 409);
      const existing = await lock.query(
        "SELECT processed_at FROM stripe_webhook_events WHERE id = $1", [event.id]
      );
      if (existing.rows[0]?.processed_at) return { received: true, duplicate: true };
      await lock.query(
        "INSERT INTO stripe_webhook_events (id, type) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING",
        [event.id, event.type]
      );
      switch (event.type) {
        case "payment_intent.succeeded":
          await this.approvePaymentIntent(
            event.data.object as Stripe.PaymentIntent
          );
          break;

        case "payment_intent.canceled":
          {
            const current = await this.stripe.paymentIntents.retrieve(event.data.object.id);
            if (current.status === "succeeded") await this.approvePaymentIntent(current);
            else if (current.status === "canceled") await this.failPaymentIntent(current, "cancelled");
          }
          break;
        case "payment_intent.payment_failed":
          // A failed card attempt does not close its reusable PaymentIntent.
          break;

        default:
          break;
      }

      await this.markWebhookEventProcessed(event.id);
      return { received: true };
    } finally {
      await lock.query("SELECT pg_advisory_unlock(hashtext($1), hashtext($2))", [
        "stripe_webhook", event.id,
      ]).catch(() => undefined);
      lock.release();
    }
  }

  async cancelPaymentIntent(userId: string, paymentIntentId: string) {
    const payment = await this.paymentsDao.findByExternalReference(
      paymentIntentId
    );

    if (!payment) throw new Error("Payment not found");
    assertDirectOwner(payment.user_id, userId, "Payment not found");
    if (payment.method !== "gateway") throw new Error("Invalid payment method");

    if (payment.status !== "pending") {
      return { payment, cancelled: false };
    }
    this.ensureSystemReviewer();

    if (!await this.cancelStripePaymentIntent(paymentIntentId)) {
      await this.approvePaymentIntent(await this.stripe.paymentIntents.retrieve(paymentIntentId));
      return { payment: await this.paymentsDao.findById({ id: payment.id }), cancelled: false };
    }

    await new PaymentLifecycleService(this.paymentsDao).close(payment.id, stripeSystemReviewerId,
      "cancelled", "Pago cancelado por el usuario", paymentIntentId);
    const updatedPayment = await this.paymentsDao.findById({ id: payment.id });

    const request = await this.paymentRequestsDao.findByPaymentId(payment.id);
    if (payment.type === "marketplace_order") {
      await this.cancelMarketplacePaymentRequest(
        payment,
        request?.targetId ?? null,
        "Pago cancelado por el usuario"
      );
      return { payment: updatedPayment, cancelled: true };
    }

    return { payment: updatedPayment, cancelled: true };
  }

  private async approvePaymentIntent(intent: Stripe.PaymentIntent) {
    const payment = await this.paymentsDao.findByExternalReference(intent.id);
    if (!payment) throw new Error("Payment not found");
    this.assertIntentBinding(payment, intent);

    if (payment.type === "marketplace_order") {
      await this.approveMarketplaceOrderPayment(payment, intent);
      return;
    }

    let request = await this.paymentRequestsDao.findByPaymentId(payment.id);
    if (request && (request.userId !== payment.user_id || request.type !== payment.type ||
        (request.targetId ?? null) !== (this.targetIdFromIntent(intent) ?? null))) {
      throw new Error("Stripe payment target mismatch");
    }
    if (!request) {
      const targetId = this.targetIdFromIntent(intent);
      request = await this.paymentRequestsDao.create(payment.user_id, {
        paymentId: payment.id,
        type: payment.type,
        ...(targetId ? { targetId } : {}),
      });
    }

    this.ensureSystemReviewer();

    const { error } = await this.db.rpc("approve_stripe_payment_request", {
      p_request_id: request.id,
      p_payment_intent_id: intent.id,
      p_system_user_id: stripeSystemReviewerId,
      p_comment: "Pago aprobado automáticamente por Stripe",
    });

    if (error) throw error;

    await this.notificationsService.createSafely({
      user_id: request.userId,
      sender_id: stripeSystemReviewerId,
      title: "Pago aprobado",
      message: `Tu pago #${payment.id} fue confirmado por Stripe.`,
      read: false,
    });
  }

  private async failPaymentIntent(
    intent: Stripe.PaymentIntent,
    status: "failed" | "cancelled"
  ) {
    const payment = await this.paymentsDao.findByExternalReference(intent.id);
    if (!payment) return;
    if (payment.status === "approved") return;

    if (payment.type === "marketplace_order") {
      await this.failMarketplaceOrderPayment(payment, intent, status);
      return;
    }

    const request = await this.paymentRequestsDao.findByPaymentId(payment.id);

    this.ensureSystemReviewer();

    const changed = await new PaymentLifecycleService(this.paymentsDao).close(payment.id,
      stripeSystemReviewerId, status,
      status === "cancelled" ? "Pago cancelado en Stripe" : "Pago fallido en Stripe", intent.id);
    if (!changed) return;

    if (request && request.status === "pending") {
      await this.notificationsService.createSafely({
        user_id: request.userId,
        sender_id: stripeSystemReviewerId,
        title: "Pago no completado",
        message:
          status === "cancelled"
            ? `Tu pago #${payment.id} fue cancelado.`
            : `Tu pago #${payment.id} no pudo completarse.`,
        read: false,
      });
    }
  }

  private async resolveTarget(input: CreateStripePaymentIntentInput): Promise<StripeTarget> {
    if (input.type === "marketplace_order") {
      throw new Error("Marketplace orders can only be paid with Tinkus");
    }
    const terms = await new PricingService().quote(input.type, input.targetId);
    return {
      ...(terms.target_id !== null ? { targetId: terms.target_id } : {}),
      amount: terms.amount_minor / 100,
      currency: terms.currency,
      label: input.type === "coin_purchase" ? `Compra de ${terms.tinkus} Tinkus`
        : input.type === "subscription" ? `Suscripción ${terms.label}` : "Upgrade a socio",
      commercial_snapshot: terms,
    };
  }

  private async approveMarketplaceOrderPayment(
    payment: Payment,
    intent: Stripe.PaymentIntent
  ) {
    const targetId = this.targetIdFromIntent(intent);
    if (!targetId) throw new Error("Marketplace order target is required");

    this.ensureSystemReviewer();

    let request = await this.paymentRequestsDao.findByPaymentId(payment.id);
    if (!request) {
      request = await this.paymentRequestsDao.create(payment.user_id, {
        paymentId: payment.id,
        type: "marketplace_order",
        targetId,
      });
    }

    const client = await dbPool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        `UPDATE payments
         SET status = 'approved',
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [payment.id]
      );

      await client.query(
        `UPDATE payment_requests
         SET status = 'approved',
             reviewed_by = $2,
             reviewed_at = CURRENT_TIMESTAMP,
             comment = 'Pago aprobado automáticamente por Stripe',
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [request.id, stripeSystemReviewerId]
      );

      const orderUpdate = await client.query(
        `UPDATE marketplace_orders
         SET status = 'paid',
             payment_id = $2,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
           AND buyer_id = $3
           AND payment_method = 'stripe'
           AND status = 'pending'`,
        [targetId, payment.id, payment.user_id]
      );

      if (orderUpdate.rowCount !== 1) {
        throw new Error("Marketplace order could not be approved");
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => null);
      throw err;
    } finally {
      client.release();
    }

    await this.notificationsService.createSafely({
      user_id: payment.user_id,
      sender_id: stripeSystemReviewerId,
      title: "Pedido pagado",
      message: `Tu pedido marketplace #${targetId} fue confirmado por Stripe.`,
      read: false,
    });
  }

  private async failMarketplaceOrderPayment(
    payment: Payment,
    intent: Stripe.PaymentIntent,
    status: "failed" | "cancelled"
  ) {
    const targetId = this.targetIdFromIntent(intent);
    if (!targetId) return;

    this.ensureSystemReviewer();

    const request = await this.paymentRequestsDao.findByPaymentId(payment.id);

    const client = await dbPool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        `UPDATE payments
         SET status = $2,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [payment.id, status]
      );

      if (request && request.status === "pending") {
        await client.query(
          `UPDATE payment_requests
           SET status = 'rejected',
               reviewed_by = $2,
               reviewed_at = CURRENT_TIMESTAMP,
               comment = $3,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [
            request.id,
            stripeSystemReviewerId,
            status === "cancelled"
              ? "Pago cancelado en Stripe"
              : "Pago fallido en Stripe",
          ]
        );
      }

      await this.cancelMarketplaceOrderAndRestoreStock(
        client,
        targetId,
        payment.user_id
      );

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => null);
      throw err;
    } finally {
      client.release();
    }

    await this.notificationsService.createSafely({
      user_id: payment.user_id,
      sender_id: stripeSystemReviewerId,
      title: "Pedido no completado",
      message:
        status === "cancelled"
          ? `Tu pedido marketplace #${targetId} fue cancelado.`
          : `Tu pedido marketplace #${targetId} no pudo completarse.`,
      read: false,
    });
  }

  private async cancelMarketplacePaymentRequest(
    payment: Payment,
    orderId: number | null,
    comment: string
  ) {
    if (!orderId) return;

    this.ensureSystemReviewer();
    const request = await this.paymentRequestsDao.findByPaymentId(payment.id);
    const client = await dbPool.connect();

    try {
      await client.query("BEGIN");

      if (request && request.status === "pending") {
        await client.query(
          `UPDATE payment_requests
           SET status = 'rejected',
               reviewed_by = $2,
               reviewed_at = CURRENT_TIMESTAMP,
               comment = $3,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [request.id, stripeSystemReviewerId, comment]
        );
      }

      await this.cancelMarketplaceOrderAndRestoreStock(
        client,
        orderId,
        payment.user_id
      );

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => null);
      throw err;
    } finally {
      client.release();
    }
  }

  private async cancelMarketplaceOrderAndRestoreStock(
    client: PoolClient,
    orderId: number,
    buyerId: string
  ) {
    const order = await client.query(
      `UPDATE marketplace_orders
       SET status = 'cancelled',
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
         AND buyer_id = $2
         AND status = 'pending'
         AND payment_method = 'stripe'
       RETURNING id`,
      [orderId, buyerId]
    );

    if (!order.rows[0]) return;

    await client.query(
      `UPDATE product_publications pp
       SET published_stock = pp.published_stock + oi.quantity,
           status = CASE
             WHEN pp.status = 'sold_out' THEN 'active'::marketplace_publication_status
             ELSE pp.status
           END,
           updated_at = CURRENT_TIMESTAMP
       FROM marketplace_order_items oi
       WHERE oi.order_id = $1
         AND oi.publication_id = pp.id`,
      [orderId]
    );
  }

  private toStripeAmount(amount: number): number {
    return toMinorUnits(amount);
  }

  private targetIdFromIntent(intent: Stripe.PaymentIntent): number | undefined {
    const rawTargetId = intent.metadata?.target_id;
    if (!rawTargetId) return undefined;

    const targetId = Number(rawTargetId);
    return Number.isInteger(targetId) && targetId > 0 ? targetId : undefined;
  }

  private ensureSystemReviewer() {
    if (!stripeSystemReviewerId) {
      throw new Error("Missing STRIPE_SYSTEM_REVIEWER_ID in .env");
    }
  }

  private async assertSystemReviewer() {
    this.ensureSystemReviewer();
    const reviewer = await query("SELECT id FROM users WHERE id = $1 AND role IN ('admin', 'master') AND status = 'active'",
      [stripeSystemReviewerId]);
    if (!reviewer.rowCount) throw new AppError("Stripe system reviewer is not configured correctly", 503);
  }

  private async cancelStalePendingGatewayPayments(
    userId: string,
    type: CreateStripePaymentIntentInput["type"]
  ) {
    const before = new Date(
      Date.now() - STALE_PAYMENT_INTENT_MINUTES * 60 * 1000
    );
    const stalePayments =
      await this.paymentsDao.findStalePendingGatewayByUser(userId, type, before);

    await Promise.all(
      stalePayments.map(async (payment) => {
        if (payment.external_reference) {
          if (!await this.cancelStripePaymentIntent(payment.external_reference)) {
            await this.approvePaymentIntent(await this.stripe.paymentIntents.retrieve(payment.external_reference));
            return;
          }
        }

        this.ensureSystemReviewer();
        await new PaymentLifecycleService(this.paymentsDao).close(payment.id,
          stripeSystemReviewerId, "expired", "Pago expirado", payment.external_reference ?? null);

        if (payment.type === "marketplace_order") {
          const request = await this.paymentRequestsDao.findByPaymentId(payment.id);
          await this.cancelMarketplacePaymentRequest(
            payment,
            request?.targetId ?? null,
            "Pago expirado"
          );
        }
      })
    );
  }

  private async cancelStripePaymentIntent(paymentIntentId: string) {
    try {
      const cancelled = await this.stripe.paymentIntents.cancel(paymentIntentId);
      return cancelled.status === "canceled";
    } catch (err) {
      const stripeError = err as Stripe.StripeRawError;
      if (stripeError.code !== "payment_intent_unexpected_state") throw err;
      const current = await this.stripe.paymentIntents.retrieve(paymentIntentId);
      if (current.status === "succeeded") return false;
      if (current.status === "canceled") return true;
      throw err;
    }
  }

  private assertIntentBinding(payment: Payment, intent: Stripe.PaymentIntent): void {
    const expected = payment.amount_minor ?? this.toStripeAmount(payment.amount);
    if (payment.method !== "gateway" || intent.status !== "succeeded" ||
        intent.amount !== expected || intent.amount_received !== expected ||
        intent.currency.toUpperCase() !== payment.currency.toUpperCase() ||
        intent.metadata.payment_id !== String(payment.id) ||
        intent.metadata.user_id !== payment.user_id || intent.metadata.type !== payment.type ||
        (payment.gateway_target_id != null && payment.gateway_target_id !== this.targetIdFromIntent(intent))) {
      throw new Error("Stripe payment target mismatch");
    }
  }

  private async markWebhookEventProcessed(eventId: string) {
    const { error } = await this.db
      .from("stripe_webhook_events")
      .update({
        processed_at: new Date().toISOString(),
      })
      .eq("id", eventId);

    if (error) throw error;
  }

}
