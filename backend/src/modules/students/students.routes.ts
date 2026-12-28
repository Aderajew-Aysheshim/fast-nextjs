import { Router } from "express";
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
router.post("/", validateBody(createStudentSchema), createStudentHandler);
router.patch("/:id", validateBody(updateStudentSchema), updateStudentHandler);
router.put("/:id", validateBody(updateStudentSchema), updateStudentHandler);
router.delete("/:id", deleteStudentHandler);

export default router;
