#!/usr/bin/env node
import { createHmac } from "node:crypto";

const LOCAL_DEV_WEBHOOK_SECRET = "whsec_fastnextjs_local_dev_secret";

function parseArgs(argv) {
  const options = {
    email: "",
    url: process.env.BACKEND_URL || "http://localhost:3000",
    secret: process.env.STRIPE_WEBHOOK_SECRET || LOCAL_DEV_WEBHOOK_SECRET,
    type: "checkout.session.completed",
    customer: `cus_local_${Date.now().toString(36)}`,
    status: "active",
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--email") options.email = argv[++i];
    else if (arg.startsWith("--email=")) options.email = arg.slice(8);
    else if (arg === "--url") options.url = argv[++i].replace(/\/+$/, "");
    else if (arg === "--secret") options.secret = argv[++i];
    else if (arg === "--type") options.type = argv[++i];
    else if (arg === "--customer") options.customer = argv[++i];
    else if (arg === "--status") options.status = argv[++i];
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

Examples:
  node scripts/simulate-stripe-event.mjs --email admin@fastnextjs.dev
  node scripts/simulate-stripe-event.mjs --email admin@fastnextjs.dev --type customer.subscription.deleted
`);
  process.exit(options.help ? 0 : 1);
}

const now = Math.floor(Date.now() / 1000);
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
            customer: options.customer,
            customer_details: { email: options.email.toLowerCase() },
            metadata: { email: options.email.toLowerCase() },
          }
        : {
            id: `sub_${Date.now().toString(36)}`,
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
