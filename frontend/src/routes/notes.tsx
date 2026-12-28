import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { NotesPage } from "./notes/NotesPage";

interface NotesSearch {
  upgraded?: string;
  checkout?: string;
}

export const notesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/notes",
  validateSearch: (search: Record<string, unknown>): NotesSearch => ({
    ...(search.upgraded ? { upgraded: String(search.upgraded) } : {}),
    ...(search.checkout ? { checkout: String(search.checkout) } : {}),
  }),
  component: NotesPage,
});
