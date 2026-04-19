import { apiFactory, API_ENDPOINTS, type ApiResponse } from '@/shared/api';
import type { LoginRequest, RegisterRequest, AuthResponse, User } from '@/shared/types';
import { tokenStorage } from '@/shared/utils/tokenStorage';

export const authService = {
  // Login
  login: async (data: LoginRequest): Promise<AuthResponse> => {
    const response = await apiFactory.post<any>(
      API_ENDPOINTS.AUTH.LOGIN,
      data
    );
    
    const token = response.responseObject?.accessToken || response.data?.accessToken;
    tokenStorage.setAccessToken(token);
    const user = await authService.getMe();
    tokenStorage.setUser(user);
    
    return {
      accessToken: token,
      refreshToken: '', // Handled by HTTP cookie
      user,
    };
  },

  // Get current user details
  getMe: async (): Promise<User> => {
    const response = await apiFactory.get<any>(API_ENDPOINTS.AUTH.ME);
    return response.responseObject || response.data;
  },

  // Register - Phase 1: Request Email Verification Code
  requestVerifyEmail: async (email: string): Promise<string> => {
    const response = await apiFactory.post<any>(
      '/auth/request-verify-email', 
      { email }
    );
    return response.message || 'Verification email sent';
  },

  // Register - Phase 2: Create Account
  register: async (data: RegisterRequest): Promise<string> => {
    const response = await apiFactory.post<any>(
      API_ENDPOINTS.AUTH.REGISTER,
      data
    );
    return response.message || 'Registered successfully';
  },

  // Logout
  logout: async (): Promise<void> => {
    try {
      await apiFactory.post(API_ENDPOINTS.AUTH.LOGOUT);
    } catch (error) {
      console.error('Logout API failed, clearing local tokens anyway');
    } finally {
      tokenStorage.clearTokens();
    }
  },

  // Google OAuth Login Action
  loginWithGoogle: () => {
    const baseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3000')
      .toString()
      .replace(/\/$/, '');
    window.location.href = `${baseUrl}/auth/google`;
  }
};
