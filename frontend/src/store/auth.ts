import { create } from "zustand";
import type { User } from "@/lib/api";
import { auth, getToken, setTokens, clearTokens } from "@/lib/api";

type AuthState = {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;

  login: (emailOrUsername: string, password: string) => Promise<void>;
  register: (email: string, username: string, displayName: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  updateUser: (userData: Partial<User>) => void;
};

let checkAuthInFlight: Promise<void> | null = null;
let checkAuthBlockedUntil = 0; // ms timestamp

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,
  isAuthenticated: false,

  login: async (emailOrUsername: string, password: string) => {
    set({ isLoading: true });

    const response = await auth.login(emailOrUsername, password);

    // ✅ canonical backend response:
    // { success, data: { user, accessToken, refreshToken } }
    const user = response?.data?.user;
    const accessToken = response?.data?.accessToken;
    const refreshToken = response?.data?.refreshToken;

    if (!user || !accessToken || !refreshToken) {
      set({ isLoading: false });
      throw new Error("Login succeeded but user/tokens were missing from the response.");
    }

    setTokens(accessToken, refreshToken);

    set({
      user,
      isAuthenticated: true,
      isLoading: false,
    });
  },

  register: async (email: string, username: string, displayName: string, password: string) => {
    set({ isLoading: true });

    const response = await auth.register(email, username, displayName, password);

    // ✅ canonical backend response:
    // { success, data: { user, accessToken, refreshToken } }
    const user = response?.data?.user;
    const accessToken = response?.data?.accessToken;
    const refreshToken = response?.data?.refreshToken;

    if (!user || !accessToken || !refreshToken) {
      set({ isLoading: false });
      throw new Error("Registration succeeded but user/tokens were missing from the response.");
    }

    setTokens(accessToken, refreshToken);

    set({
      user,
      isAuthenticated: true,
      isLoading: false,
    });
  },

  logout: async () => {
    try {
      await auth.logout();
    } catch {
      // ignore
    }

    clearTokens();

    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });
  },

  

 checkAuth: async () => {
  const token = getToken();

  if (!token) {
    set({ isLoading: false, isAuthenticated: false, user: null });
    return;
  }

  // ✅ If we were rate-limited recently, don't spam /auth/me
  if (Date.now() < checkAuthBlockedUntil) {
    set({ isLoading: false });
    return;
  }

  // ✅ Coalesce concurrent calls (StrictMode / rerenders) into ONE request
  if (checkAuthInFlight) return checkAuthInFlight;

  checkAuthInFlight = (async () => {
    try {
      set({ isLoading: true });

      const response = await auth.me();

      set({
        user: response.data,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (err: any) {
      const status = err?.status ?? err?.response?.status;

      if (status === 401) {
        // Use your existing logout flow (also hits backend logout, then clears tokens)
        await get().logout();
        return;
      }

      // ✅ IMPORTANT: 429 should NOT log you out; back off and stop loading
      if (status === 429) {
        checkAuthBlockedUntil = Date.now() + 10_000; // 10s cooldown
        set({ isLoading: false });
        return;
      }

      // Non-auth error: keep auth state, stop loading
      set({ isLoading: false });
    } finally {
      checkAuthInFlight = null;
    }
  })();

  return checkAuthInFlight;
},


  updateUser: (userData: Partial<User>) => {
    const currentUser = get().user;
    if (currentUser) set({ user: { ...currentUser, ...userData } });
  },
}));
