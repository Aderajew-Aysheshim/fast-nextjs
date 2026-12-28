import { createContext } from "react";
import type { AuthResult, PublicUser, SessionInfo } from "../../../../shared/types/index";
import type { LoginInput, RegisterInput } from "./api";

export interface AuthContextValue {
  user: PublicUser | null;
  session: SessionInfo | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<AuthResult>;
  register: (input: RegisterInput) => Promise<AuthResult>;
  logout: () => Promise<void>;
  updateCurrentUser: (user: PublicUser) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
