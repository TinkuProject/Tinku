import { supabaseAdmin } from "../../config/supabase-client.config";
import { PaymentsDAO } from "../../dao/payments.dao";
import { PaymentRequestDAO } from "../../dao/payment-requests.dao";
import { NotificationsDAO } from "../../dao/notifications.dao";
import { NotificationsService } from "../notifications.service";
import { StripeService } from "../stripe.service";

export function createStripeService(): StripeService {
  return new StripeService(supabaseAdmin, new PaymentsDAO(supabaseAdmin),
    new PaymentRequestDAO(supabaseAdmin), new NotificationsService(new NotificationsDAO(supabaseAdmin)));
}
