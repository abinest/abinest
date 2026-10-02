import {
  type AuthSession,
  type AuthTokens,
  type LoginInput,
  type PublicUser,
  type RegisterInput,
  authSessionSchema,
  authTokensSchema,
  publicUserSchema,
} from "@app/contracts";
import axios from "axios";

import { API_BASE_URL, http } from "./http";

/**
 * Typed auth endpoints. Responses are validated against the shared contracts so
 * the client never trusts an unverified server shape.
 */
export const authApi = {
  async login(input: LoginInput): Promise<AuthSession> {
    const { data } = await http.post<unknown>("/auth/login", input);
    return authSessionSchema.parse(data);
  },

  async register(input: RegisterInput): Promise<AuthSession> {
    const { data } = await http.post<unknown>("/auth/register", input);
    return authSessionSchema.parse(data);
  },

  // Uses a bare client so it never triggers the refresh interceptor recursively.
  async refresh(refreshToken: string): Promise<AuthTokens> {
    const { data } = await axios.post<unknown>(`${API_BASE_URL}/auth/refresh`, { refreshToken });
    return authTokensSchema.parse(data);
  },

  async logout(refreshToken: string): Promise<void> {
    await http.post("/auth/logout", { refreshToken });
  },

  async me(): Promise<PublicUser> {
    const { data } = await http.get<unknown>("/auth/me");
    return publicUserSchema.parse(data);
  },
};
