export interface CheckoutSessionResponse {
  url: string | null;
  configured: boolean;
  message?: string;
}

export interface BillingPortalResponse {
  url: string;
}

export interface BillingConfigResponse {
  configured: boolean;
  publishableKey: string | null;
  proPriceLabel: string;
  freeNoteLimit: number;
}
