import { Router } from "express";
import { requireAuth } from "../../auth/middleware";
import { validateBody } from "../../middlewares/validate";
import {
  createStudentHandler,
  deleteStudentHandler,
  getStudent,
  getStudents,
  updateStudentHandler,
} from "./students.controller";
import {
  createStudentSchema,
  updateStudentSchema,
} from "./students.schema";

const router = Router();

router.get("/", getStudents);
router.get("/:id", getStudent);
router.post("/", requireAuth, validateBody(createStudentSchema), createStudentHandler);
router.patch("/:id", requireAuth, validateBody(updateStudentSchema), updateStudentHandler);
router.put("/:id", requireAuth, validateBody(updateStudentSchema), updateStudentHandler);
router.delete("/:id", requireAuth, deleteStudentHandler);

export default router;
