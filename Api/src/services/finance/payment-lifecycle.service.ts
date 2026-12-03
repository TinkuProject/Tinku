import { query } from "../../config/database.config";
import { PaymentsDAO } from "../../dao/payments.dao";
import { Payment } from "../../dto/payment.dto";
import { assertDirectOwner } from "../../helper/role.helper";
import { AppError } from "../../utils/AppError";

export type GatewayCancellation = (userId: string, reference: string) => Promise<Payment>;

export class PaymentLifecycleService {
  constructor(private readonly payments: PaymentsDAO) {}

  async cancel(paymentId: number, userId: string, cancelGateway?: GatewayCancellation): Promise<Payment> {
    const payment = await this.payments.findById({ id: paymentId });
    if (!payment) throw new AppError("Payment not found", 404);
    assertDirectOwner(payment.user_id, userId, "Payment not found");
    if (payment.status === "cancelled") return payment;
    if (payment.status !== "pending") throw new AppError("Payment already processed", 409);
    if (payment.method === "gateway") {
      if (!payment.external_reference || !cancelGateway) {
        throw new AppError("Payment is still initializing", 409);
      }
      return cancelGateway(userId, payment.external_reference);
    }
    await this.close(paymentId, userId, "cancelled", "Pago cancelado por el usuario");
    return (await this.payments.findById({ id: paymentId }))!;
  }

  async close(paymentId: number, actorId: string,
    status: "cancelled" | "expired" | "failed", comment: string, gatewayReference?: string | null): Promise<boolean> {
    const result = await query<{ changed: boolean }>(
      "SELECT finance_close_payment($1, $2, $3::payment_status, $4, $5) AS changed",
      [paymentId, actorId, status, comment, gatewayReference ?? null],
      gatewayReference !== undefined ? { role: "master" } : { userId: actorId }
    );
    return result.rows[0]!.changed;
  }
}
