import { createRouter } from "@tanstack/react-router";
import { rootRoute } from "./routes/__root";
import { indexRoute } from "./routes/index";
import { studentsRoute } from "./routes/students/index";
import { studentDetailRoute } from "./routes/students/$studentId";

const routeTree = rootRoute.addChildren([
  indexRoute,
  studentsRoute,
  studentDetailRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
