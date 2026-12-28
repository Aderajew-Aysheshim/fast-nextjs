import type {
  BillingConfigResponse,
  BillingPortalResponse,
  CheckoutSessionResponse,
  CreateNoteInput,
  Note,
  NotesListResponse,
} from "../../../../shared/types/index";
import { API_BASE_URL, apiRequest, ApiError } from "../../lib/api";

export const notesKeys = {
  all: ["notes"] as const,
  list: () => [...notesKeys.all, "list"] as const,
  billingConfig: ["billing", "config"] as const,
};

export const notesApi = {
  list: () => apiRequest<NotesListResponse>("/api/notes"),
  create: (input: CreateNoteInput) =>
    apiRequest<Note>("/api/notes", { method: "POST", body: input }),
  remove: (id: string) =>
    apiRequest<void>(`/api/notes/${encodeURIComponent(id)}`, { method: "DELETE" }),
  exportCsv: async (): Promise<{ blob: Blob; filename: string }> => {
    const response = await fetch(`${API_BASE_URL}/api/notes/export`, {
      credentials: "include",
      headers: { "X-Requested-With": "XMLHttpRequest" },
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      throw new ApiError(
        body?.message ?? `Export failed (${response.status})`,
        response.status,
      );
    }
    const blob = await response.blob();
    return { blob, filename: "fastnextjs-notes.csv" };
  },
};

export const billingApi = {
  getConfig: () => apiRequest<BillingConfigResponse>("/api/billing/config"),
  createCheckout: () =>
    apiRequest<CheckoutSessionResponse>("/api/billing/checkout", { method: "POST" }),
  createPortal: () =>
    apiRequest<BillingPortalResponse>("/api/billing/portal", { method: "POST" }),
};
