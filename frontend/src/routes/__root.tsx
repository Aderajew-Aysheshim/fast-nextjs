import { createRootRoute } from "@tanstack/react-router";
import { RootLayout } from "../components/RootLayout";
import { NotFoundPage } from "./NotFoundPage";

export const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
});
