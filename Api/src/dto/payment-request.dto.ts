import { ApprovalStatus, PaymentType } from "../constants/enums.constants";
import type { CommercialTerms } from "../generated/finance-contract";

export interface PaymentRequest {
  id: number;
  userId: string;
  paymentId: number;

  type: PaymentType;
  status: ApprovalStatus;
  targetId?: number | null; //coinPackageId - subscriptionId - null por partner request

  comment?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;

  createdAt: string;
  updatedAt?: string | null;
  payment?: {
    id: number;
    method: string;
    status: string;
    amount: number;
    amount_minor?: number | null;
    currency_minor_unit?: number | null;
    commercial_snapshot?: CommercialTerms | null;
    currency: string;
    external_reference?: string | null;
    description?: string | null;
    created_at?: string | null;
    updated_at?: string | null;
  } | null;
}
