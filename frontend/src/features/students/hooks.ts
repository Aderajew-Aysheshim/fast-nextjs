import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { CreateStudentInput, UpdateStudentInput } from "../../../../shared/types/index";
import { studentsApi } from "./api";

export const studentKeys = {
  all: ["students"] as const,
  lists: () => [...studentKeys.all, "list"] as const,
  list: (search?: string) => [...studentKeys.lists(), { search: search ?? "" }] as const,
  details: () => [...studentKeys.all, "detail"] as const,
  detail: (id: number) => [...studentKeys.details(), id] as const,
};

export const useStudents = (search?: string) =>
  useQuery({
    queryKey: studentKeys.list(search),
    queryFn: () => studentsApi.list(search),
    placeholderData: keepPreviousData,
  });

export const useStudent = (id: number) =>
  useQuery({
    queryKey: studentKeys.detail(id),
    queryFn: () => studentsApi.getById(id),
    enabled: Number.isInteger(id) && id > 0,
    retry: false,
  });

export const useCreateStudent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateStudentInput) => studentsApi.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: studentKeys.all });
    },
  });
};

export const useUpdateStudent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateStudentInput }) =>
      studentsApi.update(id, input),
    onSuccess: (updated) => {
      queryClient.setQueryData(studentKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: studentKeys.lists() });
    },
  });
};

export const useDeleteStudent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => studentsApi.remove(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: studentKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: studentKeys.lists() });
    },
  });
};
