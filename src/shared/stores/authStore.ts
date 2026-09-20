import { create } from 'zustand';
import type { User } from '@/shared/schemas';

interface AuthState {
  user: User | null;
  /** CHI nam trong bo nho (CLAUDE.md muc 6). Khong bao gio ghi xuong localStorage. */
  accessToken: string | null;
  /** true khi dang kiem tra phien luc khoi dong app */
  isBootstrapping: boolean;
  setSession: (user: User, accessToken: string) => void;
  clearSession: () => void;
  setBootstrapped: () => void;
}

/**
 * CHI la mot CO BAO "lan truoc co dang nhap". Khong chua token, khong chua danh tinh.
 *
 * Co nay de phan biet hai truong hop luc mo trang:
 *   - khach vua vao lan dau      -> khong can goi gi, ve thang /login
 *   - nguoi dung F5 giua chung   -> phai goi /auth/refresh de xin access token moi
 *
 * Neu khong co co nay thi moi lan mo trang deu phai goi /auth/refresh mot cach vo ich.
 */
const HAS_SESSION_KEY = 'dau.hasSession';

/**
 * localStorage co the khong ton tai (Vitest chay environment 'node') hoac bi chan
 * (che do rieng tu cua Safari nem ngay khi setItem). Mat co bao chi lam nguoi dung
 * phai dang nhap lai, khong duoc phep lam sap app.
 */
function writeSessionFlag(on: boolean): void {
  try {
    if (on) localStorage.setItem(HAS_SESSION_KEY, '1');
    else localStorage.removeItem(HAS_SESSION_KEY);
  } catch {
    /* bo qua */
  }
}

export const hadSession = (): boolean => {
  try {
    return localStorage.getItem(HAS_SESSION_KEY) === '1';
  } catch {
    return false;
  }
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  isBootstrapping: true,

  setSession: (user, accessToken) => {
    writeSessionFlag(true);
    set({ user, accessToken, isBootstrapping: false });
  },

  clearSession: () => {
    writeSessionFlag(false);
    set({ user: null, accessToken: null, isBootstrapping: false });
  },

  setBootstrapped: () => set({ isBootstrapping: false }),
}));
