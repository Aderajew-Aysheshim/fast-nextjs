import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateNoteInput } from "../../../../shared/types/index";
import { billingApi, notesApi, notesKeys } from "./api";

export const useNotes = (enabled = true) =>
  useQuery({
    queryKey: notesKeys.list(),
    queryFn: () => notesApi.list(),
    enabled,
  });

export const useBillingConfig = () =>
  useQuery({
    queryKey: notesKeys.billingConfig,
    queryFn: () => billingApi.getConfig(),
    staleTime: 60_000,
  });

export const useCreateNote = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateNoteInput) => notesApi.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notesKeys.all });
    },
  });
};

export const useDeleteNote = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notesApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notesKeys.all });
    },
  });
};
