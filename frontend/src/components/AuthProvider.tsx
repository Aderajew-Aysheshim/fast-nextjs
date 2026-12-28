import type { ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { MeResponse, PublicUser } from "../../../shared/types/index";
import { authApi, authKeys } from "../features/auth/api";
import { AuthContext } from "../features/auth/auth-context";
import type { AuthContextValue } from "../features/auth/auth-context";

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const sessionQuery = useQuery({
    queryKey: authKeys.me,
    queryFn: authApi.getSession,
    staleTime: 60_000,
    retry: false,
  });

  const value: AuthContextValue = {
    user: sessionQuery.data?.user ?? null,
    session: sessionQuery.data?.session ?? null,
    isLoading: sessionQuery.isLoading,
    login: async (input) => {
      const result = await authApi.login(input);
      queryClient.setQueryData(authKeys.me, { user: result.user, session: result.session });
      void queryClient.invalidateQueries({ queryKey: ["students"] });
      return result;
    },
    register: async (input) => {
      const result = await authApi.register(input);
      queryClient.setQueryData(authKeys.me, { user: result.user, session: result.session });
      void queryClient.invalidateQueries({ queryKey: ["students"] });
      return result;
    },
    logout: async () => {
      try {
        await authApi.logout();
      } finally {
        queryClient.setQueryData(authKeys.me, null);
        void queryClient.invalidateQueries({ queryKey: ["students"] });
      }
    },
    updateCurrentUser: (user: PublicUser) => {
      queryClient.setQueryData(
        authKeys.me,
        (previous: MeResponse | null | undefined) =>
          previous ? { ...previous, user } : previous,
      );
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
