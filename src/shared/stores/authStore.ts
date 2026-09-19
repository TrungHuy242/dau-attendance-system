import { create } from 'zustand';
import type { CurrentUser } from '@/shared/types/user';

interface AuthState {
  user: CurrentUser | null;
  accessToken: string | null;
  /** true khi đang kiểm tra phiên lúc khởi động app */
  isBootstrapping: boolean;
  setSession: (user: CurrentUser, accessToken: string) => void;
  clearSession: () => void;
  setBootstrapped: () => void;
}

const HAS_SESSION_KEY = 'dau.hasSession';

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  isBootstrapping: true,

  setSession: (user, accessToken) => {
    localStorage.setItem(HAS_SESSION_KEY, '1');
    set({ user, accessToken, isBootstrapping: false });
  },

  clearSession: () => {
    localStorage.removeItem(HAS_SESSION_KEY);
    set({ user: null, accessToken: null, isBootstrapping: false });
  },

  setBootstrapped: () => set({ isBootstrapping: false }),
}));

export const hadSession = () => localStorage.getItem(HAS_SESSION_KEY) === '1';
