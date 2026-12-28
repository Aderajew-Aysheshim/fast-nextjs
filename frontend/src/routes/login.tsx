import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { validateSafeRedirectSearch } from "../lib/redirect";
import { LoginPage } from "./auth/LoginPage";

export const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: validateSafeRedirectSearch,
  component: LoginPage,
});
