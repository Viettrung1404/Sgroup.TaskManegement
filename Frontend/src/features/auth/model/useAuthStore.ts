import { create } from 'zustand';
import type { User, LoginRequest } from '@/shared/types';
import { authService } from '../api/auth.service';
import { tokenStorage } from '@/shared/utils/tokenStorage';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean | null; // null means checking
  isLoading: boolean;
  error: string | null;

  login: (data: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  hydrate: () => Promise<void>;
  setTokenAndUser: (token: string) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: null,
  isLoading: true,
  error: null,

  login: async (data: LoginRequest) => {
    set({ isLoading: true, error: null });
    try {
      const response = await authService.login(data);
      set({
        user: response.user,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        error: error?.response?.data?.message || error.message || 'Login failed',
        isLoading: false,
        isAuthenticated: false,
      });
      throw error;
    }
  },

  logout: async () => {
    set({ isLoading: true });
    try {
      await authService.logout();
    } finally {
      set({ user: null, isAuthenticated: false, isLoading: false, error: null });
    }
  },

  // Runs on app startup to verify existing session
  hydrate: async () => {
    if (!tokenStorage.hasTokens()) {
      set({ user: null, isAuthenticated: false, isLoading: false });
      return;
    }

    try {
      const user = await authService.getMe();
      tokenStorage.setUser(user);
      set({ user, isAuthenticated: true, isLoading: false });
    } catch (error) {
      console.error('Session hydration failed:', error);
      tokenStorage.clearTokens();
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },

  // Called from OAuth callback handler
  setTokenAndUser: async (token: string) => {
    set({ isLoading: true, error: null });
    try {
      tokenStorage.setAccessToken(token);
      const user = await authService.getMe();
      tokenStorage.setUser(user);
      set({ user, isAuthenticated: true, isLoading: false });
    } catch (error) {
      tokenStorage.clearTokens();
      set({ user: null, isAuthenticated: false, isLoading: false });
      throw error;
    }
  }
}));
