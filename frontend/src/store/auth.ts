import { create } from "zustand";
import type { User } from "@/lib/api";
import { auth, getToken, setTokens, clearTokens } from "@/lib/api";

type AuthState = {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;

  login: (emailOrUsername: string, password: string) => Promise<void>;
  register: (email: string, username: string, displayName: string, location: string, timeZone: string, password: string) => Promise<void>;
  verifyEmail: (token: string) => Promise<User>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  updateUser: (userData: Partial<User>) => void;
};

let checkAuthInFlight: Promise<void> | null = null;
let checkAuthBlockedUntil = 0; // ms timestamp
const USER_STORAGE_KEY = "authUser";

const loadStoredUser = (): User | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
};

const storeUser = (user: User | null) => {
  if (typeof window === "undefined") return;
  if (!user) {
    localStorage.removeItem(USER_STORAGE_KEY);
    return;
  }
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: loadStoredUser(),
  isLoading: true,
  isAuthenticated: Boolean(getToken()),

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

    storeUser(user);
    set({
      user,
      isAuthenticated: true,
      isLoading: false,
    });
  },

  register: async (email: string, username: string, displayName: string, location: string, timeZone: string, password: string) => {
    set({ isLoading: true });

    const response = await auth.register(email, username, displayName, location, timeZone, password);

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

    storeUser(user);
    set({
      user,
      isAuthenticated: true,
      isLoading: false,
    });
  },

  verifyEmail: async (token: string) => {
    set({ isLoading: true });

    const response = await auth.verifyEmail(token);
    const user = response?.data?.user;
    const accessToken = response?.data?.accessToken;
    const refreshToken = response?.data?.refreshToken;

    if (!user || !accessToken || !refreshToken) {
      set({ isLoading: false });
      throw new Error("Verification succeeded but user/tokens were missing from the response.");
    }

    setTokens(accessToken, refreshToken);
    storeUser(user);
    set({
      user,
      isAuthenticated: true,
      isLoading: false,
    });

    return user;
  },

  logout: async () => {
    try {
      await auth.logout();
    } catch {
      // ignore
    }

    clearTokens();
    storeUser(null);

    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });
  },

  

 checkAuth: async () => {
  const token = getToken();

  if (!token) {
    storeUser(null);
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

      storeUser(response.data);
      set({
        user: response.data,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (err: any) {
      const status = err?.status ?? err?.response?.status;

      if (status === 401) {
        clearTokens();
        storeUser(null);
        set({ user: null, isAuthenticated: false, isLoading: false });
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
    if (currentUser) {
      const nextUser = { ...currentUser, ...userData };
      storeUser(nextUser);
      set({ user: nextUser });
    }
  },
}));
