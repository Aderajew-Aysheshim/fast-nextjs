import { Router } from "express";
import type { Request, RequestHandler, Response } from "express";
import type {
  ApiSuccess,
  BillingConfigResponse,
  BillingPortalResponse,
  CheckoutSessionResponse,
} from "../../../../shared/types/index";
import { requireAuth } from "../../auth/middleware";
import { HttpError } from "../../utils/http-error";
import { getBillingConfig } from "./config";
import { handleStripeEvent } from "./service";
import {
  createBillingPortalSession,
  createCheckoutSession,
  StripeSignatureError,
  verifyStripeSignature,
} from "./stripe";

export const billingWebhookHandler: RequestHandler = (req: Request, res: Response) => {
  const config = getBillingConfig();
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(typeof req.body === "string" ? req.body : "", "utf8");
  const signatureHeader =
    typeof req.headers["stripe-signature"] === "string"
      ? req.headers["stripe-signature"]
      : undefined;

  try {
    const event = verifyStripeSignature(
      rawBody,
      signatureHeader,
      config.stripeWebhookSecret,
    );
    const result = handleStripeEvent(event);
    res.status(200).json(result);
  } catch (error) {
    if (error instanceof StripeSignatureError) {
      const body = { success: false, message: error.message };
      res.status(400).json(body);
      return;
    }
    throw error;
  }
};

export const billingRouter = Router();

billingRouter.get("/config", (_req: Request, res: Response) => {
  const config = getBillingConfig();
  const body: ApiSuccess<BillingConfigResponse> = {
    success: true,
    data: {
      configured: Boolean(config.stripeSecretKey && config.stripeProPriceId),
      publishableKey: config.stripePublishableKey || null,
      proPriceLabel: config.proPriceLabel,
      freeNoteLimit: config.freeNoteLimit,
    },
  };
  res.status(200).json(body);
});

billingRouter.post("/checkout", requireAuth, async (req: Request, res: Response) => {
  const user = req.authUser!;
  if (user.plan === "pro") {
    throw HttpError.badRequest(
      "You are already on the Pro plan. Use Manage Billing to change your subscription.",
    );
  }

  const config = getBillingConfig();
  if (!config.stripeSecretKey || !config.stripeProPriceId) {
    const body: ApiSuccess<CheckoutSessionResponse> = {
      success: true,
      data: {
        url: null,
        configured: false,
        message:
          "Stripe keys are not set yet. Test the full upgrade flow locally with: node scripts/simulate-stripe-event.mjs --email " +
          user.email,
      },
    };
    res.status(200).json(body);
    return;
  }

  const session = await createCheckoutSession(user);
  const body: ApiSuccess<CheckoutSessionResponse> = {
    success: true,
    data: { url: session.url, configured: true },
  };
  res.status(200).json(body);
});

billingRouter.post("/portal", requireAuth, async (req: Request, res: Response) => {
  const session = await createBillingPortalSession(req.authUser!);
  const body: ApiSuccess<BillingPortalResponse> = { success: true, data: session };
  res.status(200).json(body);
});
