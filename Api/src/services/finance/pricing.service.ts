import { query } from "../../config/database.config";
import type { PaymentType } from "../../constants/enums.constants";
import type { PaymentCreateInput } from "../../validation/payments.validation";
import { AppError } from "../../utils/AppError";
import { CommercialTerms, commercialTermsSchema } from "../../generated/finance-contract";
export type { CommercialTerms } from "../../generated/finance-contract";

export function assertExpectedTerms(actual: CommercialTerms, expected?: CommercialTerms) {
  if (!expected) return; // Existing installed clients remain supported.
  const keys = ["version", "type", "target_id", "label", "currency", "amount_minor", "tinkus", "duration_months"] as const;
  if (keys.some(key => actual[key] !== expected[key])) {
    throw new AppError("Payment conditions changed. Refresh the offer and reconcile any transfer before retrying.", 409);
  }
}

export function toMinorUnits(amount: number): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(amount));
  if (!match) throw new AppError("Amount must have at most two decimal places", 400);
  const minor = Number(BigInt(match[1]!) * 100n + BigInt((match[2] ?? "").padEnd(2, "0")));
  if (!Number.isSafeInteger(minor) || minor <= 0) throw new AppError("Invalid payment amount", 400);
  return minor;
}

export class PricingService {
  async bind(paymentId: number, type: PaymentType, targetId?: number): Promise<CommercialTerms> {
    const result = await query<{ terms: CommercialTerms }>(
      "SELECT finance_bind_payment($1::bigint, $2::payment_type, $3::bigint) AS terms",
      [paymentId, type, targetId ?? null]
    );
    return commercialTermsSchema.parse(result.rows[0]!.terms);
  }

  async quote(type: PaymentType, targetId?: number): Promise<CommercialTerms> {
    const result = await query<{ terms: CommercialTerms }>(
      "SELECT finance_quote($1::payment_type, $2::bigint) AS terms", [type, targetId ?? null]
    );
    return commercialTermsSchema.parse(result.rows[0]!.terms);
  }

  async prepareManual(input: PaymentCreateInput, targetId?: number) {
    const minor = toMinorUnits(input.amount);
    if ((input.amount_minor != null && input.amount_minor !== minor) ||
        (input.currency_minor_unit != null && input.currency_minor_unit !== 2)) {
      throw new AppError("Payment conditions do not match the commercial offer", 409);
    }
    // Older clients create the payment before attaching its product. The request
    // trigger validates and captures the offer before that payment can be approved.
    const terms = targetId !== undefined || input.type === "partner_upgrade"
      ? await this.quote(input.type, targetId) : null;
    if (input.expected_terms && !terms) throw new AppError("A payment target is required", 400);
    if (terms) assertExpectedTerms(terms, input.expected_terms);
    if (terms && (minor !== terms.amount_minor || input.currency !== terms.currency)) {
      throw new AppError("Payment conditions do not match the commercial offer", 409);
    }
    const { expected_terms: _expected, ...payment } = input;
    return { ...payment, amount_minor: minor, currency_minor_unit: 2, commercial_snapshot: terms };
  }
}
