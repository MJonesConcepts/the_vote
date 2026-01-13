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

    try {
      set({ isLoading: true });

      const response = await auth.me();

      set({
        user: response.data,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (err: any) {
      // Only clear tokens if it's really an auth failure.
      // With the fixed fetchAPI, true 401s become ApiError(status=401).
      const status = err?.status;

      if (status === 401) {
        clearTokens();
        set({
          user: null,
          isAuthenticated: false,
          isLoading: false,
        });
        return;
      }

      // Non-auth error (server hiccup, malformed response, etc.)
      // Keep the user "logged in" state but stop loading.
      set({ isLoading: false });
    }
  },

  updateUser: (userData: Partial<User>) => {
    const currentUser = get().user;
    if (currentUser) set({ user: { ...currentUser, ...userData } });
  },
}));
