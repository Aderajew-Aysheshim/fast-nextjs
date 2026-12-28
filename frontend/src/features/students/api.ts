import type {
  CreateStudentInput,
  Student,
  UpdateStudentInput,
} from "../../../../shared/types/index";
import { apiRequest } from "../../lib/api";

export const studentsApi = {
  list: (search?: string): Promise<Student[]> => {
    const trimmed = search?.trim();
    const query = trimmed ? `?search=${encodeURIComponent(trimmed)}` : "";
    return apiRequest<Student[]>(`/api/students${query}`);
  },
  getById: (id: number): Promise<Student> =>
    apiRequest<Student>(`/api/students/${id}`),
  create: (input: CreateStudentInput): Promise<Student> =>
    apiRequest<Student>("/api/students", { method: "POST", body: input }),
  update: (id: number, input: UpdateStudentInput): Promise<Student> =>
    apiRequest<Student>(`/api/students/${id}`, { method: "PATCH", body: input }),
  remove: (id: number): Promise<void> =>
    apiRequest<void>(`/api/students/${id}`, { method: "DELETE" }),
};
