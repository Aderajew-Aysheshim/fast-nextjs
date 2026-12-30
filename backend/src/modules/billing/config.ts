export const LOCAL_DEV_WEBHOOK_SECRET = "whsec_fastnextjs_local_dev_secret";

export const getBillingConfig = () => {
  const isProduction = process.env.NODE_ENV === "production";
  const nodeEnv = process.env.NODE_ENV ?? "development";
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY ?? "";
  const allowDevWebhookSecret =
    (nodeEnv === "development" || nodeEnv === "test") &&
    !stripeSecretKey &&
    process.env.ALLOW_DEV_WEBHOOK_SECRET !== "false";
  const parsedLimit = Number(process.env.FREE_NOTE_LIMIT ?? 3);

  return {
    isProduction,
    stripeSecretKey,
    stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? "",
    stripeProPriceId: process.env.STRIPE_PRO_PRICE_ID ?? "",
    stripeWebhookSecret:
      process.env.STRIPE_WEBHOOK_SECRET || (allowDevWebhookSecret ? LOCAL_DEV_WEBHOOK_SECRET : ""),
    proPriceLabel: process.env.STRIPE_PRO_PRICE_LABEL || "$19/month",
    freeNoteLimit:
      Number.isInteger(parsedLimit) && parsedLimit > 0 ? parsedLimit : 3,
    appUrl: (process.env.APP_URL || "http://localhost:5173").replace(/\/+$/, ""),
  };
};
