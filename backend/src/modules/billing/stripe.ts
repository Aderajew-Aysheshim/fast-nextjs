import { createHmac, timingSafeEqual } from "node:crypto";
import { getAuthDb } from "../../auth/db";
import { HttpError } from "../../utils/http-error";
import { getBillingConfig } from "./config";

export interface StripeEvent {
  id: string;
  type: string;
  created?: number;
  data: {
    object: Record<string, unknown>;
  };
}

export class StripeSignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeSignatureError";
  }
}

export const computeStripeSignature = (
  timestamp: number | string,
  rawBody: string | Buffer,
  secret: string,
): string =>
  createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");

export const verifyStripeSignature = (
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secret: string,
  toleranceSeconds = 300,
): StripeEvent => {
  if (!secret) {
    throw new StripeSignatureError("Webhook signing secret is not configured on this server.");
  }
  if (!signatureHeader) {
    throw new StripeSignatureError("Missing Stripe-Signature header.");
  }

  let timestamp = "";
  const signatures: string[] = [];
  for (const part of signatureHeader.split(",")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (key === "t" && value) timestamp = value;
    if (key === "v1" && value) signatures.push(value);
  }

  if (!timestamp || signatures.length === 0) {
    throw new StripeSignatureError("Malformed Stripe-Signature header.");
  }

  const timestampNum = Number(timestamp);
  if (!Number.isFinite(timestampNum)) {
    throw new StripeSignatureError("Invalid timestamp in Stripe-Signature header.");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - timestampNum) > toleranceSeconds) {
    throw new StripeSignatureError(
      "Stripe-Signature timestamp outside of tolerance window (replay protection).",
    );
  }

  const expected = Buffer.from(computeStripeSignature(timestamp, rawBody, secret), "utf8");
  const matched = signatures.some((signature) => {
    const candidate = Buffer.from(signature, "utf8");
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  });

  if (!matched) {
    throw new StripeSignatureError("Stripe signature verification failed.");
  }

  const rawString = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : rawBody;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawString);
  } catch {
    throw new StripeSignatureError("Webhook payload is not valid JSON.");
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    typeof (parsed as { type?: unknown }).type !== "string"
  ) {
    throw new StripeSignatureError("Invalid Stripe event payload.");
  }

  return parsed as StripeEvent;
};

const stripeApiRequest = async (
  path: string,
  params: Record<string, string>,
): Promise<Record<string, unknown>> => {
  const secretKey = getBillingConfig().stripeSecretKey;
  if (!secretKey) {
    throw new HttpError(503, "Stripe is not configured. Set STRIPE_SECRET_KEY first.");
  }

  const body = new URLSearchParams(params);
  let response: Response;
  try {
    response = await fetch(`https://api.stripe.com${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new HttpError(502, "Stripe request failed: could not reach Stripe.");
  }

  let json: { error?: { message?: string } } & Record<string, unknown>;
  try {
    json = (await response.json()) as typeof json;
  } catch {
    throw new HttpError(502, `Stripe request failed: invalid response (${response.status}).`);
  }

  if (!response.ok) {
    const message = json.error?.message ?? `Stripe API error (${response.status})`;
    throw new HttpError(502, `Stripe request failed: ${message}`);
  }

  return json;
};

const getStripeCustomerId = (userId: string): string | null => {
  const row = getAuthDb()
    .query("SELECT stripe_customer_id FROM users WHERE id = ?")
    .get(userId) as { stripe_customer_id: string | null } | null;
  return row?.stripe_customer_id ?? null;
};

export const createCheckoutSession = async (
  user: { id: string; email: string },
): Promise<{ url: string; id: string }> => {
  const config = getBillingConfig();
  if (!config.stripeProPriceId) {
    throw new HttpError(503, "STRIPE_PRO_PRICE_ID is not configured.");
  }

  const existingCustomer = getStripeCustomerId(user.id);
  const params: Record<string, string> = {
    mode: "subscription",
    "line_items[0][price]": config.stripeProPriceId,
    "line_items[0][quantity]": "1",
    client_reference_id: user.id,
    "metadata[user_id]": user.id,
    "subscription_data[metadata][user_id]": user.id,
    success_url: `${config.appUrl}/notes?upgraded=1`,
    cancel_url: `${config.appUrl}/notes?checkout=canceled`,
    allow_promotion_codes: "true",
  };

  if (existingCustomer) {
    params.customer = existingCustomer;
  } else {
    params.customer_email = user.email;
  }

  const session = await stripeApiRequest("/v1/checkout/sessions", params);
  if (typeof session.url !== "string" || !session.url) {
    throw new HttpError(502, "Stripe did not return a Checkout URL.");
  }
  return { url: session.url, id: String(session.id ?? "") };
};

export const createBillingPortalSession = async (
  user: { id: string },
): Promise<{ url: string }> => {
  const config = getBillingConfig();
  const customer = getStripeCustomerId(user.id);
  if (!customer) {
    throw HttpError.badRequest(
      "No Stripe billing profile exists for this account yet. Upgrade to Pro first.",
    );
  }

  const session = await stripeApiRequest("/v1/billing_portal/sessions", {
    customer,
    return_url: `${config.appUrl}/notes`,
  });

  if (typeof session.url !== "string" || !session.url) {
    throw new HttpError(502, "Stripe did not return a Billing Portal URL.");
  }
  return { url: session.url };
};
