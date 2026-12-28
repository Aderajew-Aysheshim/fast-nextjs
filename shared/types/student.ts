export interface Student {
  id: number;
  name: string;
  email: string;
  age: number;
  major: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateStudentInput {
  name: string;
  email: string;
  age: number;
  major: string;
}

export type UpdateStudentInput = Partial<CreateStudentInput>;
