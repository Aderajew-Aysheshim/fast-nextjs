import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { ResetPasswordPage } from "./auth/ResetPasswordPage";

export const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  validateSearch: (raw: Record<string, unknown>): { token?: string } =>
    typeof raw.token === "string" && raw.token.length > 0 ? { token: raw.token } : {},
  component: ResetPasswordPage,
});
