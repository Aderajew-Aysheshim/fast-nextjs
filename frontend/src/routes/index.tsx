import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { DashboardPage } from "./DashboardPage";

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: DashboardPage,
});
