import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createHmac } from "node:crypto";
import type { Server } from "node:http";
import type { ApiSuccess, AuthResult, MeResponse } from "../../shared/types/index";
import { app } from "../src/app";

const TEST_SECRET = "whsec_test_secret_for_billing_suite";

let server: Server;
let baseUrl = "";
let token = "";
let userId = "";
let userEmail = "";

const signBody = (body: string, timestamp = Math.floor(Date.now() / 1000), secret = TEST_SECRET) => {
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`, "utf8")
    .digest("hex");
  return `t=${timestamp},v1=${signature}`;
};

const sendWebhook = (payload: unknown, signature?: string) => {
  const raw = JSON.stringify(payload);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (signature !== undefined) headers["Stripe-Signature"] = signature;
  return fetch(`${baseUrl}/api/billing/webhook`, { method: "POST", headers, body: raw });
};

const getMyPlan = async (): Promise<string> => {
  const res = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = (await res.json()) as ApiSuccess<MeResponse>;
  return body.data.user.plan;
};

beforeAll(async () => {
  process.env.STRIPE_WEBHOOK_SECRET = TEST_SECRET;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_PRO_PRICE_ID;

  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (address && typeof address === "object") {
    baseUrl = `http://127.0.0.1:${address.port}`;
  }

  userEmail = `billing-user-${Date.now()}@example.com`;
  const reg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Billing Tester", email: userEmail, password: "BillingPass123!" }),
  });
  const body = (await reg.json()) as ApiSuccess<AuthResult>;
  token = body.data.token;
  userId = body.data.user.id;
});

afterAll(async () => {
  delete process.env.STRIPE_WEBHOOK_SECRET;
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

describe("Stripe billing & webhook security", () => {
  it("exposes public billing config and sandbox guidance when Stripe keys are unset", async () => {
    const config = await fetch(`${baseUrl}/api/billing/config`);
    const configBody = (await config.json()) as {
      data: { configured: boolean; freeNoteLimit: number };
    };
    expect(config.status).toBe(200);
    expect(configBody.data.configured).toBe(false);
    expect(configBody.data.freeNoteLimit).toBeGreaterThan(0);

    const checkout = await fetch(`${baseUrl}/api/billing/checkout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    const checkoutBody = (await checkout.json()) as {
      data: { url: string | null; configured: boolean; message: string };
    };
    expect(checkout.status).toBe(200);
    expect(checkoutBody.data.configured).toBe(false);
    expect(checkoutBody.data.url).toBeNull();
    expect(checkoutBody.data.message).toContain("simulate-stripe-event");
  });

  it("rejects unsigned, badly signed, and replayed old-timestamp webhooks", async () => {
    const payload = {
      id: "evt_bad",
      type: "checkout.session.completed",
      data: { object: { client_reference_id: userId, customer: "cus_hack" } },
    };
    const unsigned = await sendWebhook(payload);
    expect(unsigned.status).toBe(400);

    const badSig = await sendWebhook(payload, signBody(JSON.stringify(payload), undefined, "wrong_secret"));
    expect(badSig.status).toBe(400);

    const oldTimestamp = Math.floor(Date.now() / 1000) - 3600;
    const replayed = await sendWebhook(payload, signBody(JSON.stringify(payload), oldTimestamp));
    expect(replayed.status).toBe(400);

    expect(await getMyPlan()).toBe("free");
  });

  it("ignores unpaid or non-subscription checkout events and deduplicates replays", async () => {
    const unpaid = {
      id: "evt_unpaid_1",
      type: "checkout.session.completed",
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          mode: "subscription",
          payment_status: "unpaid",
          client_reference_id: userId,
          customer: "cus_test_fastnextjs_1",
        },
      },
    };
    const unpaidRes = await sendWebhook(unpaid, signBody(JSON.stringify(unpaid)));
    expect(unpaidRes.status).toBe(200);
    expect(await getMyPlan()).toBe("free");

    const oneTime = {
      id: "evt_onetime_1",
      type: "checkout.session.completed",
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          mode: "payment",
          payment_status: "paid",
          client_reference_id: userId,
          customer: "cus_test_fastnextjs_1",
        },
      },
    };
    const oneTimeRes = await sendWebhook(oneTime, signBody(JSON.stringify(oneTime)));
    expect(oneTimeRes.status).toBe(200);
    expect(await getMyPlan()).toBe("free");
  });

  it("upgrades a user to pro on a valid checkout.session.completed and downgrades on deletion", async () => {
    const now = Math.floor(Date.now() / 1000);
    const upgradePayload = {
      id: "evt_upgrade_1",
      type: "checkout.session.completed",
      created: now,
      data: {
        object: {
          mode: "subscription",
          payment_status: "paid",
          client_reference_id: userId,
          customer: "cus_test_fastnextjs_1",
          subscription: "sub_test_fastnextjs_1",
          customer_details: { email: userEmail },
        },
      },
    };
    const upgradeRaw = JSON.stringify(upgradePayload);
    const upgrade = await sendWebhook(upgradePayload, signBody(upgradeRaw));
    const upgradeBody = (await upgrade.json()) as { received: boolean; handled: boolean };
    expect(upgrade.status).toBe(200);
    expect(upgradeBody.handled).toBe(true);
    expect(await getMyPlan()).toBe("pro");

    const replay = await sendWebhook(upgradePayload, signBody(upgradeRaw));
    const replayBody = (await replay.json()) as { handled: boolean; detail: string };
    expect(replay.status).toBe(200);
    expect(replayBody.handled).toBe(false);
    expect(replayBody.detail).toContain("Duplicate");

    const portalAttempt = await fetch(`${baseUrl}/api/billing/portal`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(portalAttempt.status).toBe(503);

    const staleDeletePayload = {
      id: "evt_delete_stale",
      type: "customer.subscription.deleted",
      created: now - 60,
      data: {
        object: {
          id: "sub_test_fastnextjs_1",
          customer: "cus_test_fastnextjs_1",
          status: "canceled",
        },
      },
    };
    await sendWebhook(staleDeletePayload, signBody(JSON.stringify(staleDeletePayload)));
    expect(await getMyPlan()).toBe("pro");

    const deletePayload = {
      id: "evt_delete_1",
      type: "customer.subscription.deleted",
      created: now + 60,
      data: {
        object: {
          id: "sub_test_fastnextjs_1",
          customer: "cus_test_fastnextjs_1",
          status: "canceled",
        },
      },
    };
    const deleted = await sendWebhook(
      deletePayload,
      signBody(JSON.stringify(deletePayload)),
    );
    expect(deleted.status).toBe(200);
    expect(await getMyPlan()).toBe("free");
  });

  it("acknowledges unrelated valid Stripe events without applying changes", async () => {
    const other = {
      id: "evt_other_1",
      type: "payment_intent.succeeded",
      data: { object: { id: "pi_123" } },
    };
    const res = await sendWebhook(other, signBody(JSON.stringify(other)));
    const body = (await res.json()) as { received: boolean; handled: boolean };
    expect(res.status).toBe(200);
    expect(body.received).toBe(true);
    expect(body.handled).toBe(false);
  });

  it("documents billing endpoints in the OpenAPI spec", async () => {
    const res = await fetch(`${baseUrl}/openapi.json`);
    const spec = (await res.json()) as { paths: Record<string, unknown> };
    expect(spec.paths["/api/billing/checkout"]).toBeDefined();
    expect(spec.paths["/api/billing/webhook"]).toBeDefined();
  });
});
