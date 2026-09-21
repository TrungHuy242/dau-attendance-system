import { create } from 'zustand';
import type { User } from '@/shared/schemas';

interface AuthState {
  user: User | null;
  /** CHI nam trong bo nho (CLAUDE.md muc 6). Khong bao gio ghi xuong localStorage. */
  accessToken: string | null;
  /** true khi dang kiem tra phien luc khoi dong app */
  isBootstrapping: boolean;
  /**
   * Loi nhan mot lan hien o trang dang nhap, vi du sau khi doi mat khau xong va
   * bi buoc dang nhap lai.
   *
   * KHONG dung `location.state` cho viec nay: khi `clearSession()` chay, guard
   * `RequireAuth` render lai va tu `<Navigate to="/login" state={{from}} />`,
   * de len `state` ma man hinh goi vua gui. Loi nhan nam trong store thi khong
   * phu thuoc vao chuyen ai dieu huong truoc.
   */
  notice: string | null;
  setSession: (user: User, accessToken: string) => void;
  setNotice: (notice: string) => void;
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
  notice: null,

  setSession: (user, accessToken) => {
    writeSessionFlag(true);
    // Dang nhap duoc roi thi loi nhan het viec.
    set({ user, accessToken, isBootstrapping: false, notice: null });
  },

  /**
   * CO Y khong dat lai `notice`: `set` cua Zustand tron nong, nen loi nhan dat
   * ngay truoc khi don phien van con de trang dang nhap doc duoc.
   */
  clearSession: () => {
    writeSessionFlag(false);
    set({ user: null, accessToken: null, isBootstrapping: false });
  },

  setNotice: (notice) => set({ notice }),

  setBootstrapped: () => set({ isBootstrapping: false }),
}));
