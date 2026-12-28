import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "../__root";
import { StudentDetailPage } from "./StudentDetailPage";

export const studentDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/students/$studentId",
  component: StudentDetailPage,
});
