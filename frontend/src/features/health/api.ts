import { useQuery } from "@tanstack/react-query";
import type { HealthStatus } from "../../../../shared/types/index";
import { apiRequest } from "../../lib/api";

export const healthKeys = {
  status: ["health"] as const,
};

export const fetchHealth = (): Promise<HealthStatus> =>
  apiRequest<HealthStatus>("/health");

export const useHealth = () =>
  useQuery({
    queryKey: healthKeys.status,
    queryFn: fetchHealth,
    refetchInterval: 15_000,
    retry: false,
  });
