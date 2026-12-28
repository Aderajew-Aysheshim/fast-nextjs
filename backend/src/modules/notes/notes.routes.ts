import { Router } from "express";
import type { Request, Response } from "express";
import type { ApiSuccess, Note, NotesListResponse } from "../../../../shared/types/index";
import { requireAuth, requirePlan } from "../../auth/middleware";
import { validateBody } from "../../middlewares/validate";
import { HttpError } from "../../utils/http-error";
import { createNoteSchema } from "./notes.schema";
import {
  buildNotesCsv,
  createNoteForUser,
  deleteNoteForUser,
  listNotesForUser,
} from "./notes.service";

const router = Router();

router.use(requireAuth);

router.get("/export", requirePlan("pro"), (req: Request, res: Response) => {
  const csv = buildNotesCsv(req.authUser!);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="fastnextjs-notes.csv"');
  res.status(200).send(csv);
});

router.get("/", (req: Request, res: Response) => {
  const data = listNotesForUser(req.authUser!);
  const body: ApiSuccess<NotesListResponse> = { success: true, data };
  res.status(200).json(body);
});

router.post(
  "/",
  validateBody(createNoteSchema),
  (req: Request, res: Response) => {
    const note = createNoteForUser(req.authUser!, req.body);
    const body: ApiSuccess<Note> = { success: true, data: note };
    res.status(201).json(body);
  },
);

router.delete("/:id", (req: Request, res: Response) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id) throw HttpError.badRequest("Note ID is required");

  deleteNoteForUser(req.authUser!, id);
  res.status(204).send();
});

export default router;
