import { auditLog } from "../../auth/audit";
import { getAuthDb, getUserRowByEmail, getUserRowById } from "../../auth/db";
import type { UserRow } from "../../auth/db";
import type { PlanTier } from "../../../../shared/types/index";
import type { StripeEvent } from "./stripe";

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing"]);

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const asNonEmptyString = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;

export const applyUserPlan = (
  userId: string,
  plan: PlanTier,
  stripeCustomerId?: string | null,
): UserRow | undefined => {
  const db = getAuthDb();
  const now = new Date().toISOString();
  if (stripeCustomerId !== undefined) {
    db.query(
      "UPDATE users SET plan = ?, stripe_customer_id = COALESCE(?, stripe_customer_id), updated_at = ? WHERE id = ?",
    ).run(plan, stripeCustomerId, now, userId);
  } else {
    db.query("UPDATE users SET plan = ?, updated_at = ? WHERE id = ?").run(plan, now, userId);
  }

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

  switch (event.type) {
    case "checkout.session.completed": {
      const user = resolveTargetUser(obj);
      if (!user) {
        auditLog("billing.user_not_found", { eventType: event.type });
        return { received: true, handled: false, detail: "No matching user found" };
      }
      applyUserPlan(user.id, "pro", asNonEmptyString(obj.customer) ?? null);
      return { received: true, handled: true, detail: "Plan upgraded to pro" };
    }

    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const user = resolveTargetUser(obj);
      if (!user) {
        return { received: true, handled: false, detail: "No matching user for subscription" };
      }
      const status = asNonEmptyString(obj.status) ?? "";
      const plan: PlanTier = ACTIVE_SUBSCRIPTION_STATUSES.has(status) ? "pro" : "free";
      applyUserPlan(user.id, plan, asNonEmptyString(obj.customer) ?? null);
      return { received: true, handled: true, detail: `Subscription ${status} -> ${plan}` };
    }

    case "customer.subscription.deleted": {
      const user = resolveTargetUser(obj);
      if (!user) {
        return { received: true, handled: false, detail: "No matching user for deletion" };
      }
      applyUserPlan(user.id, "free");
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
