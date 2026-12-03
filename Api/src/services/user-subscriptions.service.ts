import { UserSubscriptionsDAO } from "../dao/user-subscriptions.dao";
import { SubscriptionPlansDAO } from "../dao/subscription-plans.dao";
import { CreateUserSubscriptionInput, UpdateUserSubscriptionInput,
  UserSubscriptionIdInput, UserSubscriptionByUserInput,
} from "../validation/user-subscriptions.validation";
import { UserSubscription } from "../dto/user-subscription.dto";
import { EntitlementsService } from "./finance/entitlements.service";

export class UserSubscriptionsService {
  constructor(
    private readonly dao: UserSubscriptionsDAO,
    private readonly plansDao: SubscriptionPlansDAO
  ) {}

  async create(
    input: CreateUserSubscriptionInput
  ): Promise<UserSubscription> {
    const plan = await this.plansDao.findById({ id: input.plan_id });

    if (!plan || plan.status !== "active") {
      throw new Error("Subscription plan not found");
    }

    const startDate = input.start_date ?? new Date();

    const endDate = await new EntitlementsService().subscriptionEnd(startDate, plan.duration_months);

    return this.dao.create({
      ...input,
      start_date: startDate,
      end_date: endDate,
    });
  }

  async getAll(): Promise<UserSubscription[]> {
    return this.dao.findAll();
  }

  async getById(
    input: UserSubscriptionIdInput
  ): Promise<UserSubscription> {
    const sub = await this.dao.findById(input);

    if (!sub) {
      throw new Error("Subscription not found");
    }

    return sub;
  }

  async getByUser(
    input: UserSubscriptionByUserInput
  ): Promise<UserSubscription[]> {
    return this.dao.findByUser(input);
  }

  async getCurrentByUser(
    input: UserSubscriptionByUserInput
  ): Promise<UserSubscription | null> {

    const subs = await this.dao.findByUser(input);

    return new EntitlementsService().currentSubscription(subs);
  }

  async update(
    input: UpdateUserSubscriptionInput
  ): Promise<UserSubscription> {
    const exists = await this.dao.exists({ id: input.id });

    if (!exists) {
      throw new Error("Subscription not found");
    }

    return this.dao.update(input);
  }

  async delete(input: UserSubscriptionIdInput): Promise<void> {
    const exists = await this.dao.exists(input);

    if (!exists) {
      throw new Error("Subscription not found");
    }

    await this.dao.delete(input);
  }

  async cancel(
    input: UserSubscriptionIdInput
  ): Promise<UserSubscription> {
    const exists = await this.dao.exists(input);

    if (!exists) {
      throw new Error("Subscription not found");
    }

    return this.dao.update({
      id: input.id,
      status: "cancelled",
    });
  }
}
