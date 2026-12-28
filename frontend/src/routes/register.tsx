import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { validateSafeRedirectSearch } from "../lib/redirect";
import { RegisterPage } from "./auth/RegisterPage";

export const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/register",
  validateSearch: validateSafeRedirectSearch,
  component: RegisterPage,
});
