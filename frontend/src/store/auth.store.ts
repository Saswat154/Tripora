import { create } from 'zustand';
import { AuthUser } from '@/types/api';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isHydrated: boolean;
  setSession: (user: AuthUser, accessToken: string, refreshToken?: string | null) => void;
  setAccessToken: (accessToken: string, refreshToken?: string | null) => void;
  setUser: (user: AuthUser | null) => void;
  clearSession: () => void;
  hydrate: () => void;
}

const STORAGE_KEY = 'tripora_auth_v1';

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isHydrated: false,

  setSession: (user, accessToken, refreshToken = null) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ user, accessToken, refreshToken })
      );
    }
    set({ user, accessToken, refreshToken, isHydrated: true });
  },

  setAccessToken: (accessToken, refreshToken) => {
    set((state) => {
      const nextRefresh = refreshToken !== undefined ? refreshToken : state.refreshToken;
      if (typeof window !== 'undefined' && state.user) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            user: state.user,
            accessToken,
            refreshToken: nextRefresh,
          })
        );
      }
      return { accessToken, refreshToken: nextRefresh };
    });
  },

  setUser: (user) => {
    set((state) => {
      if (typeof window !== 'undefined' && user) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            user,
            accessToken: state.accessToken,
            refreshToken: state.refreshToken,
          })
        );
      }
      return { user };
    });
  },

  clearSession: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
    set({ user: null, accessToken: null, refreshToken: null, isHydrated: true });
  },

  hydrate: () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        set({ isHydrated: true });
        return;
      }
      const parsed = JSON.parse(raw) as {
        user?: AuthUser;
        accessToken?: string;
        refreshToken?: string;
      };
      set({
        user: parsed.user ?? null,
        accessToken: parsed.accessToken ?? null,
        refreshToken: parsed.refreshToken ?? null,
        isHydrated: true,
      });
    } catch {
      set({ isHydrated: true });
    }
  },
}));
