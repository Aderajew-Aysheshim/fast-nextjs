import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { AccountPage } from "./account/AccountPage";

export const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account",
  component: AccountPage,
});
