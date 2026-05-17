import { create } from 'zustand';
import type { AuthResponse, User } from '../../features/auth/types';
import { tokenStorage } from './tokenStorage';

interface AuthState {
  accessToken: string | null;
  user: User | null;
  isAuthenticated: boolean;
  setAuth: (auth: AuthResponse) => void;
  clearAuth: () => void;
  loadFromStorage: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  isAuthenticated: false,
  setAuth: (auth) => {
    const user = { userId: auth.userId, email: auth.email, name: auth.name, role: auth.role };
    tokenStorage.setToken(auth.accessToken);
    tokenStorage.setUser(user);
    set({ accessToken: auth.accessToken, user, isAuthenticated: true });
  },
  clearAuth: () => { tokenStorage.clear(); set({ accessToken: null, user: null, isAuthenticated: false }); },
  loadFromStorage: () => {
    const accessToken = tokenStorage.getToken();
    const user = tokenStorage.getUser<User>();
    set({ accessToken, user, isAuthenticated: Boolean(accessToken && user) });
  },
}));
