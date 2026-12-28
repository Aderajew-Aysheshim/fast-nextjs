import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "../__root";
import { StudentsPage } from "./StudentsPage";

interface StudentsSearch {
  search?: string;
}

export const studentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/students",
  validateSearch: (raw: Record<string, unknown>): StudentsSearch => {
    return typeof raw.search === "string" && raw.search.length > 0
      ? { search: raw.search }
      : {};
  },
  component: StudentsPage,
});
