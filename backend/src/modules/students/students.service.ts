import type {
  CreateStudentInput,
  Student,
  UpdateStudentInput,
} from "../../../../shared/types/index";
import { HttpError } from "../../utils/http-error";

const defaultSeed: CreateStudentInput[] = [
  {
    name: "Alice Johnson",
    email: "alice.johnson@example.com",
    age: 20,
    major: "Computer Science",
  },
  {
    name: "Bob Smith",
    email: "bob.smith@example.com",
    age: 22,
    major: "Electrical Engineering",
  },
  {
    name: "Charlie Davis",
    email: "charlie.davis@example.com",
    age: 19,
    major: "Mathematics",
  },
  {
    name: "Diana Lee",
    email: "diana.lee@example.com",
    age: 21,
    major: "Physics",
  },
];

let students: Student[] = [];
let nextId = 1;

const clone = (student: Student): Student => ({ ...student });

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export const resetStudents = (
  seed: CreateStudentInput[] = defaultSeed,
): void => {
  const now = new Date().toISOString();
  nextId = 1;
  students = seed.map((input) => ({
    id: nextId++,
    name: input.name,
    email: normalizeEmail(input.email),
    age: input.age,
    major: input.major,
    createdAt: now,
    updatedAt: now,
  }));
};

resetStudents();

export const getAllStudents = (search?: string): Student[] => {
  const query = search?.trim().toLowerCase();
  const filtered = query
    ? students.filter(
        (student) =>
          student.name.toLowerCase().includes(query) ||
          student.email.toLowerCase().includes(query) ||
          student.major.toLowerCase().includes(query),
      )
    : students;
  return filtered.map(clone);
};

export const getStudentById = (id: number): Student => {
  const student = students.find((item) => item.id === id);
  if (!student) {
    throw HttpError.notFound(`Student with id ${id} not found`);
  }
  return clone(student);
};

export const createStudent = (input: CreateStudentInput): Student => {
  const email = normalizeEmail(input.email);
  if (students.some((student) => student.email === email)) {
    throw HttpError.conflict(`A student with email ${email} already exists`);
  }
  const now = new Date().toISOString();
  const student: Student = {
    id: nextId++,
    name: input.name.trim(),
    email,
    age: input.age,
    major: input.major.trim(),
    createdAt: now,
    updatedAt: now,
  };
  students.push(student);
  return clone(student);
};

export const updateStudent = (
  id: number,
  input: UpdateStudentInput,
): Student => {
  const index = students.findIndex((student) => student.id === id);
  const existing = students[index];
  if (index === -1 || !existing) {
    throw HttpError.notFound(`Student with id ${id} not found`);
  }

  const email = input.email !== undefined ? normalizeEmail(input.email) : existing.email;
  if (students.some((student) => student.id !== id && student.email === email)) {
    throw HttpError.conflict(`A student with email ${email} already exists`);
  }

  const updated: Student = {
    ...existing,
    name: input.name !== undefined ? input.name.trim() : existing.name,
    email,
    age: input.age ?? existing.age,
    major: input.major !== undefined ? input.major.trim() : existing.major,
    updatedAt: new Date().toISOString(),
  };
  students[index] = updated;
  return clone(updated);
};

export const deleteStudent = (id: number): void => {
  const index = students.findIndex((student) => student.id === id);
  if (index === -1) {
    throw HttpError.notFound(`Student with id ${id} not found`);
  }
  students.splice(index, 1);
};
