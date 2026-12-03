import { query } from "../../config/database.config";
import { UserSubscription } from "../../dto/user-subscription.dto";

export class EntitlementsService {
  async subscriptionEnd(start: Date, months: number): Promise<Date> {
    const result = await query<{ end_date: Date }>(
      "SELECT finance_subscription_end($1::timestamp, $2::integer) AS end_date", [start, months]
    );
    return result.rows[0]!.end_date;
  }

  currentSubscription(subscriptions: UserSubscription[], now = new Date()): UserSubscription | null {
    return subscriptions.filter(subscription => subscription.status === "active" &&
      subscription.start_date <= now && (!subscription.end_date || subscription.end_date > now))
      .sort((a, b) => b.start_date.getTime() - a.start_date.getTime())[0] ?? null;
  }
}
