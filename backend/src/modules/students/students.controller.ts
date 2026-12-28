import type { Request, Response } from "express";
import type {
  ApiSuccess,
  CreateStudentInput,
  Student,
  UpdateStudentInput,
} from "../../../../shared/types/index";
import { HttpError } from "../../utils/http-error";
import {
  createStudent,
  deleteStudent,
  getAllStudents,
  getStudentById,
  updateStudent,
} from "./students.service";

const parseId = (raw: unknown): number => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(id) || id <= 0) {
    throw HttpError.badRequest("Student id must be a positive integer");
  }
  return id;
};

export const getStudents = (req: Request, res: Response): void => {
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const body: ApiSuccess<Student[]> = {
    success: true,
    data: getAllStudents(search),
  };
  res.status(200).json(body);
};

export const getStudent = (req: Request, res: Response): void => {
  const body: ApiSuccess<Student> = {
    success: true,
    data: getStudentById(parseId(req.params.id)),
  };
  res.status(200).json(body);
};

export const createStudentHandler = (req: Request, res: Response): void => {
  const input = req.body as CreateStudentInput;
  const body: ApiSuccess<Student> = {
    success: true,
    data: createStudent(input),
  };
  res.status(201).json(body);
};

export const updateStudentHandler = (req: Request, res: Response): void => {
  const input = req.body as UpdateStudentInput;
  const body: ApiSuccess<Student> = {
    success: true,
    data: updateStudent(parseId(req.params.id), input),
  };
  res.status(200).json(body);
};

export const deleteStudentHandler = (req: Request, res: Response): void => {
  deleteStudent(parseId(req.params.id));
  res.status(204).send();
};
