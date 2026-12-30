import { auditLog } from "../../auth/audit";
import { getAuthDb, getUserRowByEmail, getUserRowById } from "../../auth/db";
import type { UserRow } from "../../auth/db";
import type { PlanTier } from "../../../../shared/types/index";
import type { StripeEvent } from "./stripe";

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing"]);
const PAID_CHECKOUT_STATUSES = new Set(["paid", "no_payment_required"]);

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const asNonEmptyString = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;

const recordProcessedEvent = (event: StripeEvent): boolean => {
  const eventId = asNonEmptyString(event.id);
  if (!eventId) return true;
  const result = getAuthDb()
    .query("INSERT OR IGNORE INTO stripe_events (id, type, processed_at) VALUES (?, ?, ?)")
    .run(eventId, event.type ?? "", new Date().toISOString());
  return result.changes === 1;
};

const getEventTimestamp = (event: StripeEvent): number =>
  typeof event.created === "number" && Number.isFinite(event.created)
    ? Math.floor(event.created)
    : 0;

const isNotStale = (user: UserRow, eventTs: number): boolean =>
  eventTs >= (user.stripe_event_ts ?? 0);

const isMatchingSubscription = (user: UserRow, subscriptionId: string | undefined): boolean =>
  !user.stripe_subscription_id ||
  !subscriptionId ||
  user.stripe_subscription_id === subscriptionId;

export const applyUserPlan = (
  userId: string,
  plan: PlanTier,
  options: {
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
    eventTs?: number;
  } = {},
): UserRow | undefined => {
  const db = getAuthDb();
  const current = getUserRowById(userId);
  if (!current) return undefined;

  let customerId = current.stripe_customer_id;
  if (options.stripeCustomerId) {
    const owner = findUserByStripeCustomerId(options.stripeCustomerId);
    if (owner && owner.id !== userId) {
      auditLog("billing.customer_conflict", {
        userId,
        customerId: options.stripeCustomerId,
        ownerId: owner.id,
      });
    } else {
      customerId = options.stripeCustomerId;
    }
  }

  const subscriptionId =
    options.stripeSubscriptionId !== undefined
      ? options.stripeSubscriptionId
      : (current.stripe_subscription_id ?? null);
  const eventTs = Math.max(current.stripe_event_ts ?? 0, options.eventTs ?? 0);
  const now = new Date().toISOString();

  db.query(
    "UPDATE users SET plan = ?, stripe_customer_id = ?, stripe_subscription_id = ?, stripe_event_ts = ?, updated_at = ? WHERE id = ?",
  ).run(plan, customerId, subscriptionId, eventTs, now, userId);

  auditLog("billing.plan_changed", { userId, plan, via: "stripe_webhook" });
  return getUserRowById(userId);
};

export const findUserByStripeCustomerId = (
  customerId: string,
): UserRow | undefined =>
  (getAuthDb()
    .query("SELECT * FROM users WHERE stripe_customer_id = ?")
    .get(customerId) as UserRow | null | undefined) ?? undefined;

const resolveTargetUser = (obj: Record<string, unknown>): UserRow | undefined => {
  const metadata = asRecord(obj.metadata);
  const customerDetails = asRecord(obj.customer_details);

  const explicitUserId =
    asNonEmptyString(obj.client_reference_id) ?? asNonEmptyString(metadata?.user_id);
  if (explicitUserId) {
    const byId = getUserRowById(explicitUserId);
    if (byId) return byId;
  }

  const customerId = asNonEmptyString(obj.customer);
  if (customerId) {
    const byCustomer = findUserByStripeCustomerId(customerId);
    if (byCustomer) return byCustomer;
  }

  const email =
    asNonEmptyString(customerDetails?.email) ??
    asNonEmptyString(obj.customer_email) ??
    asNonEmptyString(metadata?.email);
  if (email) {
    return getUserRowByEmail(email);
  }

  return undefined;
};

export const handleStripeEvent = (
  event: StripeEvent,
): { received: true; handled: boolean; detail: string } => {
  const obj = event?.data?.object;
  if (!obj || typeof obj !== "object") {
    return { received: true, handled: false, detail: "Event has no data.object payload" };
  }

  if (!recordProcessedEvent(event)) {
    return { received: true, handled: false, detail: "Duplicate event ignored" };
  }

  const eventTs = getEventTimestamp(event);

  switch (event.type) {
    case "checkout.session.completed": {
      const mode = asNonEmptyString(obj.mode);
      const paymentStatus = asNonEmptyString(obj.payment_status);
      if (mode !== "subscription" || !paymentStatus || !PAID_CHECKOUT_STATUSES.has(paymentStatus)) {
        return {
          received: true,
          handled: false,
          detail: "Checkout not paid for a subscription; waiting for payment confirmation",
        };
      }

      const user = resolveTargetUser(obj);
      if (!user) {
        auditLog("billing.user_not_found", { eventType: event.type });
        return { received: true, handled: false, detail: "No matching user found" };
      }
      if (!isNotStale(user, eventTs)) {
        return { received: true, handled: false, detail: "Stale checkout event ignored" };
      }

      applyUserPlan(user.id, "pro", {
        stripeCustomerId: asNonEmptyString(obj.customer) ?? null,
        stripeSubscriptionId: asNonEmptyString(obj.subscription) ?? null,
        eventTs,
      });
      return { received: true, handled: true, detail: "Plan upgraded to pro" };
    }

    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const user = resolveTargetUser(obj);
      if (!user) {
        return { received: true, handled: false, detail: "No matching user for subscription" };
      }
      const subscriptionId = asNonEmptyString(obj.id);
      if (!isMatchingSubscription(user, subscriptionId)) {
        return { received: true, handled: false, detail: "Unrelated subscription event ignored" };
      }
      if (!isNotStale(user, eventTs)) {
        return { received: true, handled: false, detail: "Stale subscription event ignored" };
      }
      const status = asNonEmptyString(obj.status) ?? "";
      const plan: PlanTier = ACTIVE_SUBSCRIPTION_STATUSES.has(status) ? "pro" : "free";
      applyUserPlan(user.id, plan, {
        stripeCustomerId: asNonEmptyString(obj.customer) ?? null,
        stripeSubscriptionId: subscriptionId ?? null,
        eventTs,
      });
      return { received: true, handled: true, detail: `Subscription ${status} -> ${plan}` };
    }

    case "customer.subscription.deleted": {
      const user = resolveTargetUser(obj);
      if (!user) {
        return { received: true, handled: false, detail: "No matching user for deletion" };
      }
      const subscriptionId = asNonEmptyString(obj.id);
      if (!isMatchingSubscription(user, subscriptionId)) {
        return { received: true, handled: false, detail: "Unrelated subscription deletion ignored" };
      }
      if (!isNotStale(user, eventTs)) {
        return { received: true, handled: false, detail: "Stale subscription deletion ignored" };
      }
      applyUserPlan(user.id, "free", {
        stripeSubscriptionId: null,
        eventTs,
      });
      return { received: true, handled: true, detail: "Subscription ended -> downgraded to free" };
    }

    case "invoice.payment_failed": {
      auditLog("billing.invoice_payment_failed", {
        customerId: asNonEmptyString(obj.customer) ?? "unknown",
      });
      return {
        received: true,
        handled: true,
        detail: "Payment failure recorded (grace period retained until subscription.updated)",
      };
    }

    default:
      return { received: true, handled: false, detail: `Ignored event type ${event.type}` };
  }
};
