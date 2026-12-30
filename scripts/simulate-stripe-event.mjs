#!/usr/bin/env node
import { createHash, createHmac } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LOCAL_DEV_WEBHOOK_SECRET = "whsec_fastnextjs_local_dev_secret";

function loadBackendEnv() {
  const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "backend", ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadBackendEnv();

function parseArgs(argv) {
  const options = {
    email: "",
    url: process.env.BACKEND_URL || "http://localhost:3000",
    secret: process.env.STRIPE_WEBHOOK_SECRET || LOCAL_DEV_WEBHOOK_SECRET,
    type: "checkout.session.completed",
    customer: `cus_local_${Date.now().toString(36)}`,
    status: "active",
    subscription: "",
  };

  const takeValue = (arg) => {
    const value = argv[++i];
    if (value === undefined || value.startsWith("--")) {
      console.error(`Error: missing value for ${arg}`);
      process.exit(1);
    }
    return value;
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--email") options.email = takeValue(arg);
    else if (arg.startsWith("--email=")) options.email = arg.slice(8);
    else if (arg === "--url") options.url = takeValue(arg).replace(/\/+$/, "");
    else if (arg === "--secret") options.secret = takeValue(arg);
    else if (arg === "--type") options.type = takeValue(arg);
    else if (arg === "--customer") options.customer = takeValue(arg);
    else if (arg === "--status") options.status = takeValue(arg);
    else if (arg === "--subscription") options.subscription = takeValue(arg);
    else {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    }
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));

if (options.help || !options.email) {
  console.log(`
Simulate a signed Stripe webhook against a running FastNextJS backend (local testing).

Usage:
  node scripts/simulate-stripe-event.mjs --email user@example.com [options]

Options:
  --email <email>      Account email to upgrade/downgrade (required)
  --url <url>          Backend URL (default: http://localhost:3000 or BACKEND_URL)
  --secret <secret>    Webhook secret (default: STRIPE_WEBHOOK_SECRET or local dev secret)
  --type <eventType>   checkout.session.completed (default) or customer.subscription.deleted
  --customer <id>      Stripe customer id (defaults to a fresh cus_local_... id)
  --status <status>    Subscription status for subscription events (default: active)
  --subscription <id>  Subscription id (defaults to a stable id derived from the email)

Examples:
  node scripts/simulate-stripe-event.mjs --email admin@fastnextjs.dev
  node scripts/simulate-stripe-event.mjs --email admin@fastnextjs.dev --type customer.subscription.deleted
`);
  process.exit(options.help ? 0 : 1);
}

const now = Math.floor(Date.now() / 1000);
const subscriptionId =
  options.subscription ||
  `sub_local_${createHash("sha256").update(options.email.toLowerCase()).digest("hex").slice(0, 16)}`;
const payload = {
  id: `evt_local_${Date.now()}`,
  object: "event",
  created: now,
  type: options.type,
  livemode: false,
  data: {
    object:
      options.type === "checkout.session.completed"
        ? {
            id: `cs_test_${Date.now().toString(36)}`,
            object: "checkout.session",
            mode: "subscription",
            status: "complete",
            payment_status: "paid",
            customer: options.customer,
            subscription: subscriptionId,
            customer_details: { email: options.email.toLowerCase() },
            metadata: { email: options.email.toLowerCase() },
          }
        : {
            id: subscriptionId,
            object: "subscription",
            status: options.status,
            customer: options.customer,
            metadata: { email: options.email.toLowerCase() },
          },
  },
};

const rawBody = JSON.stringify(payload);
const signature = createHmac("sha256", options.secret)
  .update(`${now}.${rawBody}`, "utf8")
  .digest("hex");

const response = await fetch(`${options.url.replace(/\/+$/, "")}/api/billing/webhook`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Stripe-Signature": `t=${now},v1=${signature}`,
  },
  body: rawBody,
});

const text = await response.text();
console.log(`HTTP ${response.status}`);
try {
  console.log(JSON.stringify(JSON.parse(text), null, 2));
} catch {
  console.log(text);
}

if (response.ok) {
  console.log(`\nDone! Reload http://localhost:5173/notes or /account to see the updated plan for ${options.email}.`);
} else {
  console.error("\nWebhook rejected. Check that the backend is running and STRIPE_WEBHOOK_SECRET matches.");
  process.exit(1);
}
