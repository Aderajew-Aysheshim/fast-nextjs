import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { ForgotPasswordPage } from "./auth/ForgotPasswordPage";

export const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forgot-password",
  component: ForgotPasswordPage,
});
