import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { VerifyEmailPage } from "./auth/VerifyEmailPage";

export const verifyEmailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/verify-email",
  validateSearch: (raw: Record<string, unknown>): { token?: string } =>
    typeof raw.token === "string" && raw.token.length > 0 ? { token: raw.token } : {},
  component: VerifyEmailPage,
});
