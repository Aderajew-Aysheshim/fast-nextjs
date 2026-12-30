import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createHmac } from "node:crypto";
import type { Server } from "node:http";
import type {
  ApiFailure,
  ApiSuccess,
  AuthResult,
  NotesListResponse,
} from "../../shared/types/index";
import { app } from "../src/app";
import { getAuthDb } from "../src/auth/db";

const WEBHOOK_SECRET = "whsec_notes_monetization_suite";
const PRO_CUSTOMER_ID = "cus_notes_lifecycle_1";

let server: Server;
let baseUrl = "";
let freeToken = "";
let freeUserId = "";
let freeUserEmail = "";
let otherUserToken = "";
let adminToken = "";

const apiFetch = (
  path: string,
  method: string,
  token: string,
  body?: unknown,
  origin?: string,
) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(origin ? { Origin: origin } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

let eventClock = Math.floor(Date.now() / 1000);

const sendSignedStripeEvent = async (type: string, object: Record<string, unknown>) => {
  eventClock += 1;
  const payload = JSON.stringify({
    id: `evt_notes_${Date.now()}_${Math.random()}`,
    type,
    created: eventClock,
    data: { object },
  });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", WEBHOOK_SECRET).update(`${t}.${payload}`, "utf8").digest("hex");

  const res = await fetch(`${baseUrl}/api/billing/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Stripe-Signature": `t=${t},v1=${v1}` },
    body: payload,
  });
  expect(res.status).toBe(200);
};

const registerUser = async (emailPrefix: string): Promise<AuthResult> => {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Notes Tester",
      email: `${emailPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`,
      password: "NotesPassword123!",
    }),
  });
  const body = (await res.json()) as ApiSuccess<AuthResult>;
  return body.data;
};

beforeAll(async () => {
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (address && typeof address === "object") {
    baseUrl = `http://127.0.0.1:${address.port}`;
  }

  const freeUser = await registerUser("free-author");
  freeToken = freeUser.token;
  freeUserId = freeUser.user.id;
  freeUserEmail = freeUser.user.email;

  const otherUser = await registerUser("other-author");
  otherUserToken = otherUser.token;

  const admin = await registerUser("admin");
  adminToken = admin.token;
  getAuthDb().query("UPDATE users SET role = 'admin' WHERE id = ?").run(admin.user.id);
});

afterAll(async () => {
  delete process.env.STRIPE_WEBHOOK_SECRET;
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

describe("monetized Notes module (free quota vs Pro perks)", () => {
  it("requires authentication for all notes endpoints", async () => {
    const res = await fetch(`${baseUrl}/api/notes`);
    expect(res.status).toBe(401);
    const exportRes = await fetch(`${baseUrl}/api/notes/export`);
    expect(exportRes.status).toBe(401);
  });

  it("enforces Origin allowlist CSRF protection on cross-origin mutations", async () => {
    const res = await apiFetch(
      "/api/notes",
      "POST",
      freeToken,
      { title: "Cross origin" },
      "https://evil.example.com",
    );
    expect(res.status).toBe(403);
  });

  it("caps free users at FREE_NOTE_LIMIT notes and blocks Pro CSV export with 403", async () => {
    for (let i = 1; i <= 3; i++) {
      const res = await apiFetch(
        "/api/notes",
        "POST",
        freeToken,
        { title: `Free note ${i}`, content: `Body ${i}` },
      );
      expect(res.status).toBe(201);
    }

    const fourth = await apiFetch(
      "/api/notes",
      "POST",
      freeToken,
      { title: "Over quota note" },
    );
    const fourthBody = (await fourth.json()) as ApiFailure;
    expect(fourth.status).toBe(403);
    expect(fourthBody.message).toContain("Upgrade to Pro");

    const list = await apiFetch("/api/notes", "GET", freeToken);
    const listBody = (await list.json()) as ApiSuccess<NotesListResponse>;
    expect(listBody.data.notes.length).toBe(3);
    expect(listBody.data.usage.canCreate).toBe(false);
    expect(listBody.data.usage.canExport).toBe(false);
    expect(listBody.data.usage.limit).toBe(3);

    const exportBlocked = await apiFetch("/api/notes/export", "GET", freeToken);
    expect(exportBlocked.status).toBe(403);
  });

  it("isolates notes per user (other users get 404 when deleting someone else's note)", async () => {
    const list = await apiFetch("/api/notes", "GET", freeToken);
    const body = (await list.json()) as ApiSuccess<NotesListResponse>;
    const victimNoteId = body.data.notes[0]!.id;

    const steal = await apiFetch(`/api/notes/${victimNoteId}`, "DELETE", otherUserToken);
    expect(steal.status).toBe(404);

    const after = await apiFetch("/api/notes", "GET", freeToken);
    const afterBody = (await after.json()) as ApiSuccess<NotesListResponse>;
    expect(afterBody.data.notes.some((n) => n.id === victimNoteId)).toBe(true);
  });

  it("upgrades to Pro via signed webhook, unlocks CSV export, and downgrades safely on cancellation", async () => {
    await sendSignedStripeEvent("checkout.session.completed", {
      mode: "subscription",
      payment_status: "paid",
      client_reference_id: freeUserId,
      customer: PRO_CUSTOMER_ID,
      subscription: "sub_notes_lifecycle_1",
      customer_details: { email: freeUserEmail },
    });

    const fifthOverFreeLimit = await apiFetch(
      "/api/notes",
      "POST",
      freeToken,
      { title: "=SUM(A1:A9) formula safe title", content: "Hello, \"CSV\"\nworld" },
    );
    expect(fifthOverFreeLimit.status).toBe(201);

    const exportRes = await apiFetch("/api/notes/export", "GET", freeToken);
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("content-type")).toContain("text/csv");
    const csv = await exportRes.text();
    expect(csv).toContain("formula safe title");
    expect(csv).toContain("'=SUM(A1:A9)");

    await sendSignedStripeEvent("customer.subscription.deleted", {
      id: "sub_notes_lifecycle_1",
      customer: PRO_CUSTOMER_ID,
      status: "canceled",
    });

    const afterCancel = await apiFetch("/api/notes", "GET", freeToken);
    const afterCancelBody = (await afterCancel.json()) as ApiSuccess<NotesListResponse>;
    expect(afterCancelBody.data.usage.plan).toBe("free");
    expect(afterCancelBody.data.usage.limit).toBe(3);
    expect(afterCancelBody.data.notes.length).toBe(4);
    expect(afterCancelBody.data.usage.canCreate).toBe(false);

    expect((await apiFetch("/api/notes/export", "GET", freeToken)).status).toBe(403);

    expect(afterCancelBody.data.usage.canCreate).toBe(false);
    for (const note of afterCancelBody.data.notes.slice(0, 2)) {
      expect((await apiFetch(`/api/notes/${note.id}`, "DELETE", freeToken)).status).toBe(204);
    }
    const afterDelete = await apiFetch("/api/notes", "GET", freeToken);
    const afterDeleteBody = (await afterDelete.json()) as ApiSuccess<NotesListResponse>;
    expect(afterDeleteBody.data.notes.length).toBe(2);
    expect(afterDeleteBody.data.usage.canCreate).toBe(true);
    expect(
      (await apiFetch("/api/notes", "POST", freeToken, { title: "Back within free quota" })).status,
    ).toBe(201);
  });

  it("allows admins to bypass plan gates without changing plan", async () => {
    const adminExport = await apiFetch("/api/notes/export", "GET", adminToken);
    expect(adminExport.status).toBe(200);

    for (let i = 1; i <= 5; i++) {
      const res = await apiFetch("/api/notes", "POST", adminToken, { title: `Admin note ${i}` });
      expect(res.status).toBe(201);
    }
  });

  it("validates note payloads and exposes notes endpoints in OpenAPI", async () => {
    const invalid = await apiFetch("/api/notes", "POST", otherUserToken, { title: "   " });
    expect(invalid.status).toBe(400);

    const spec = (await (await fetch(`${baseUrl}/openapi.json`)).json()) as {
      paths: Record<string, unknown>;
    };
    expect(spec.paths["/api/notes"]).toBeDefined();
    expect(spec.paths["/api/notes/export"]).toBeDefined();
  });
});
