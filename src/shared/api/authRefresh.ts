import type { AxiosError, AxiosInstance } from 'axios';
import { authResponseSchema, type AuthResponse } from '@/shared/schemas';
import { hadSession, useAuthStore } from '@/shared/stores/authStore';

declare module 'axios' {
  export interface InternalAxiosRequestConfig {
    /**
     * Danh dau request DA duoc phat lai mot lan sau khi refresh thanh cong.
     * Neu ban phat lai van 401 thi access token moi cung khong duoc chap nhan:
     * dung lai, khong refresh vong hai.
     */
    _replayedAfterRefresh?: boolean;
  }
}

/**
 * Nhung endpoint KHONG BAO GIO duoc kich hoat refresh khi bi 401.
 *
 * - `/auth/refresh` — chinh no that bai ma lai goi no thi thanh vong lap vo han.
 * - `/auth/login`   — 401 o day nghia la sai email/mat khau, khong phai het han phien.
 * - `/auth/logout`  — dang di ra, khong co phien nao de cuu.
 */
const NO_REFRESH_PATHS = ['/auth/refresh', '/auth/login', '/auth/logout'] as const;

const isNoRefreshPath = (url: string | undefined): boolean => {
  const path = (url ?? '').split('?')[0] ?? '';
  return NO_REFRESH_PATHS.some((p) => path === p || path.endsWith(p));
};

/**
 * Lan goi `/auth/refresh` DANG chay, dung chung cho moi request 401 cung luc.
 * `null` nghia la khong co lan nao dang chay.
 */
let inFlightRefresh: Promise<AuthResponse> | null = null;

async function callRefresh(client: AxiosInstance): Promise<AuthResponse> {
  try {
    // Khong gui body: danh tinh nam o cookie refresh do backend set (CLAUDE.md muc 6).
    const res = await client.post('/auth/refresh');
    const data = authResponseSchema.parse(res.data);
    useAuthStore.getState().setSession(data.user, data.accessToken);
    return data;
  } finally {
    // Dat lai NGAY khi lan goi nay ket thuc, du thanh cong hay that bai.
    // Bo dong nay di thi sau mot lan refresh hong, bien van tro toi mot Promise
    // da reject va moi 401 ve sau deu tra loi cu — phien khong bao gio cuu duoc nua.
    inFlightRefresh = null;
  }
}

/**
 * Goi `/auth/refresh` DUNG MOT LAN cho ca chum 401 xay ra dong thoi.
 *
 * Request thu nhat tao lan goi that; request thu hai, thu ba... nhan lai chinh
 * Promise do va cung cho mot ket qua. Khong co chuyen 5 request 401 sinh ra
 * 5 luot refresh (STEP5 muc 6).
 */
export function refreshSession(client: AxiosInstance): Promise<AuthResponse> {
  inFlightRefresh ??= callRefresh(client);
  return inFlightRefresh;
}

/**
 * Gan interceptor xac thuc vao mot axios instance.
 *
 * Tach ra khoi `axiosClient.ts` de test dung duoc instance rieng cua no
 * (baseURL tuyet doi, khong co trinh duyet) ma van chay dung doan code that.
 */
export function attachAuthInterceptors(client: AxiosInstance): void {
  client.interceptors.request.use((config) => {
    const token = useAuthStore.getState().accessToken;
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });

  client.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const config = error.config;

      if (error.response?.status !== 401 || !config) {
        return Promise.reject(error);
      }

      // Het duong cuu: don phien va tra loi ve cho noi goi.
      if (isNoRefreshPath(config.url) || config._replayedAfterRefresh) {
        useAuthStore.getState().clearSession();
        return Promise.reject(error);
      }

      try {
        await refreshSession(client);
      } catch {
        /**
         * Refresh hong. Don phien -> `user` thanh null -> `RequireAuth` render lai
         * va tu dieu huong ve /login, giu duoc duong dan cu trong `state.from`.
         *
         * Reject bang loi 401 GOC chu khong bang loi cua refresh: noi goi quan tam
         * request cua no da hong, khong quan tam phien het han o buoc nao.
         * Diem quan trong la CO reject — request dang cho khong duoc treo vinh vien.
         */
        useAuthStore.getState().clearSession();
        return Promise.reject(error);
      }

      config._replayedAfterRefresh = true;
      // Xoa header cu de interceptor request gan access token MOI vua nhan duoc.
      if (config.headers) delete config.headers.Authorization;
      return client(config);
    },
  );
}

/**
 * Khoi phuc phien luc mo app (STEP5 muc 6).
 *
 * Thay cho ban va tam o buoc 3 (`setBootstrapped()` vo dieu kien, F5 la mat phien).
 * `client` truyen vao chu khong import `axiosClient` de tranh vong phu thuoc
 * `axiosClient -> authRefresh -> axiosClient`.
 */
export async function bootstrapSession(client: AxiosInstance): Promise<void> {
  if (!hadSession()) {
    // Chua tung dang nhap tren may nay: khong goi gi ca, ve thang /login.
    useAuthStore.getState().setBootstrapped();
    return;
  }

  try {
    // Thanh cong thi chinh `callRefresh` da goi `setSession`.
    await refreshSession(client);
  } catch {
    useAuthStore.getState().clearSession();
  }
}
