import { create } from "zustand";
import type { AuthPayload, RegisterPendingPayload, User, VerifyEmailPayload } from "@/lib/api";
import { auth, users, getToken, setTokens, clearTokens } from "@/lib/api";
import { ENABLE_ZKID } from "@/lib/flags";
import { requireZkidLoginUnlock } from "@/lib/zkid";

const PENDING_AVATAR_KEY = 'iswi_pending_avatar';
const PENDING_AVATAR_TYPE_KEY = 'iswi_pending_avatar_type';

async function uploadPendingAvatar() {
  try {
    const dataUrl = localStorage.getItem(PENDING_AVATAR_KEY);
    const mimeType = localStorage.getItem(PENDING_AVATAR_TYPE_KEY) || 'image/jpeg';
    if (!dataUrl) return;
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], 'avatar', { type: mimeType });
    await users.uploadAvatar(file);
    localStorage.removeItem(PENDING_AVATAR_KEY);
    localStorage.removeItem(PENDING_AVATAR_TYPE_KEY);
  } catch {
    // silent — user can set avatar from settings
  }
}

type AuthState = {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;

  login: (emailOrUsername: string, password: string) => Promise<void>;
  acceptAuthPayload: (payload: AuthPayload) => void;
  clearLocalSession: () => void;
  register: (email: string, username: string, displayName: string, location: string, timeZone: string, password: string) => Promise<RegisterPendingPayload>;
  verifyEmail: (token: string) => Promise<VerifyEmailPayload>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  checkAuth: () => Promise<void>;
  updateUser: (userData: Partial<User>) => void;
};

let checkAuthInFlight: Promise<void> | null = null;
let checkAuthBlockedUntil = 0; // ms timestamp
const USER_STORAGE_KEY = "authUser";

const storeUser = (user: User | null) => {
  if (typeof window === "undefined") return;
  if (!user) {
    localStorage.removeItem(USER_STORAGE_KEY);
    return;
  }
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,
  isAuthenticated: false,

  login: async (emailOrUsername: string, password: string) => {
    set({ isLoading: true });

    let response: Awaited<ReturnType<typeof auth.login>>;
    try {
      if (ENABLE_ZKID) {
        await requireZkidLoginUnlock(emailOrUsername);
      }

      response = await auth.login(emailOrUsername, password);
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }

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

    // Upload avatar saved during registration if present
    uploadPendingAvatar().then(() => {
      auth.me().then((res) => {
        storeUser(res.data);
        set({ user: res.data });
      }).catch(() => {});
    });
  },


  acceptAuthPayload: (payload: AuthPayload) => {
    const { user, accessToken, refreshToken } = payload;
    if (!user || !accessToken || !refreshToken) {
      throw new Error("Login approval succeeded but user/tokens were missing from the response.");
    }
    setTokens(accessToken, refreshToken);
    storeUser(user);
    set({ user, isAuthenticated: true, isLoading: false });
  },
  clearLocalSession: () => {
    clearTokens();
    storeUser(null);
    set({ user: null, isAuthenticated: false, isLoading: false });
  },

  register: async (email: string, username: string, displayName: string, location: string, timeZone: string, password: string) => {
    set({ isLoading: true });
    const response = await auth.register(email, username, displayName, location, timeZone, password);
    set({ isLoading: false });
    return response.data;
  },

  verifyEmail: async (token: string) => {
    set({ isLoading: true });
    try {
      const response = await auth.verifyEmail(token);
      return response.data;
    } finally {
      set({ isLoading: false });
    }
  },

  deleteAccount: async () => {
    set({ isLoading: true });
    try {
      await auth.deleteAccount();
      clearTokens();
      storeUser(null);
      set({ user: null, isAuthenticated: false, isLoading: false });
    } finally {
      set({ isLoading: false });
    }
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
