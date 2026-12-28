import { createRouter } from "@tanstack/react-router";
import { rootRoute } from "./routes/__root";
import { indexRoute } from "./routes/index";
import { studentsRoute } from "./routes/students/index";
import { studentDetailRoute } from "./routes/students/$studentId";
import { notesRoute } from "./routes/notes";
import { loginRoute } from "./routes/login";
import { registerRoute } from "./routes/register";
import { forgotPasswordRoute } from "./routes/forgot-password";
import { resetPasswordRoute } from "./routes/reset-password";
import { verifyEmailRoute } from "./routes/verify-email";
import { accountRoute } from "./routes/account";

const routeTree = rootRoute.addChildren([
  indexRoute,
  studentsRoute,
  studentDetailRoute,
  notesRoute,
  loginRoute,
  registerRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  verifyEmailRoute,
  accountRoute,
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
