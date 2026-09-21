# BƯỚC 3 — Khởi tạo dự án, layout, routing, route guard

Kết quả mong đợi khi xong bước này:
- `npm run dev` chạy trên `https://localhost:5173`
- Trang `/login` cho chọn role (đăng nhập giả lập, sẽ thay bằng API thật ở bước 6)
- Vào đúng layout theo role, menu đúng danh sách màn hình đã chốt
- Gõ URL của role khác → trang 403
- F5 không bị đá ra ngoài

---

## 1. Lệnh khởi tạo

```bash
npm create vite@latest dau-attendance-fe -- --template react-ts
cd dau-attendance-fe

npm i antd @ant-design/icons react-router-dom @tanstack/react-query zustand \
      react-hook-form zod @hookform/resolvers axios dayjs recharts

npm i -D vite-plugin-mkcert @types/node
```

---

## 2. Cấu hình

### `vite.config.ts`
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import mkcert from 'vite-plugin-mkcert';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), mkcert()],
  server: {
    https: true,
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true, secure: false },
    },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
});
```

### `tsconfig.json` — thêm vào `compilerOptions`
```json
"baseUrl": ".",
"paths": { "@/*": ["src/*"] },
"strict": true,
"noUnusedLocals": true
```

---

## 3. Hằng số & kiểu dữ liệu

### `src/shared/constants/roles.ts`
```ts
export const ROLE = {
  ADMIN: 'ADMIN',
  LECTURER: 'LECTURER',
  STUDENT: 'STUDENT',
} as const;

export type Role = (typeof ROLE)[keyof typeof ROLE];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Quản trị viên',
  LECTURER: 'Giảng viên',
  STUDENT: 'Sinh viên',
};

export const HOME_PATH: Record<Role, string> = {
  ADMIN: '/admin',
  LECTURER: '/lecturer',
  STUDENT: '/student',
};
```

### `src/shared/types/user.ts`
```ts
import type { Role } from '@/shared/constants/roles';

export interface CurrentUser {
  id: string;
  fullName: string;
  role: Role;
  /** Chỉ có với STUDENT */
  studentCode?: string;
}
```

---

## 4. Auth store

Access token giữ trong bộ nhớ. Chỉ lưu localStorage một cờ `hasSession` để sau khi F5 biết có nên gọi refresh hay không — bản thân token không nằm ở đó.

### `src/shared/stores/authStore.ts`
```ts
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
```

---

## 5. Axios client

Phần refresh token để `TODO`, nối ở bước 5 khi có mock API.

### `src/shared/api/axiosClient.ts`
```ts
import axios from 'axios';
import { useAuthStore } from '@/shared/stores/authStore';

export const axiosClient = axios.create({
  baseURL: '/api',
  withCredentials: true, // refresh token nằm ở cookie httpOnly
  timeout: 15000,
});

axiosClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

axiosClient.interceptors.response.use(
  (res) => res,
  (error) => {
    // TODO (bước 5): 401 -> gọi /auth/refresh một lần -> thất bại thì clearSession
    if (error.response?.status === 401) {
      useAuthStore.getState().clearSession();
    }
    return Promise.reject(error);
  },
);
```

---

## 6. Providers

### `src/app/providers.tsx`
```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider, App as AntdApp } from 'antd';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import type { PropsWithChildren } from 'react';

dayjs.locale('vi');

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

export function Providers({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider
        locale={viVN}
        theme={{ token: { colorPrimary: '#1d4ed8', borderRadius: 6 } }}
      >
        <AntdApp>{children}</AntdApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
```

---

## 7. Route guard

### `src/app/guards.tsx`
```tsx
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spin } from 'antd';
import { useAuthStore } from '@/shared/stores/authStore';
import type { Role } from '@/shared/constants/roles';

export function RequireAuth() {
  const { user, isBootstrapping } = useAuthStore();
  const location = useLocation();

  if (isBootstrapping) return <Spin fullscreen tip="Đang tải..." />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return <Outlet />;
}

export function RequireRole({ allow }: { allow: Role[] }) {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (!allow.includes(user.role)) return <Navigate to="/403" replace />;
  return <Outlet />;
}
```

---

## 8. Layout dùng chung

Ba layout khác nhau ở danh sách menu, phần khung giống nhau. Viết một `AppShell` rồi ba layout truyền menu vào.

### `src/layouts/AppShell.tsx`
```tsx
import { Layout, Menu, Dropdown, Avatar, Typography } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import type { MenuProps } from 'antd';
import { useAuthStore } from '@/shared/stores/authStore';
import { ROLE_LABEL } from '@/shared/constants/roles';

const { Header, Sider, Content } = Layout;

export function AppShell({ items }: { items: MenuProps['items'] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, clearSession } = useAuthStore();

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider breakpoint="lg" collapsedWidth="0" theme="light">
        <div style={{ padding: 16, fontWeight: 600 }}>Điểm danh DAU</div>
        <Menu
          mode="inline"
          items={items}
          selectedKeys={[location.pathname]}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
          <Typography.Text type="secondary">
            {user && ROLE_LABEL[user.role]}
          </Typography.Text>
          <Dropdown
            menu={{
              items: [
                { key: 'password', label: 'Đổi mật khẩu', onClick: () => navigate('/change-password') },
                { key: 'logout', label: 'Đăng xuất', danger: true, onClick: () => { clearSession(); navigate('/login'); } },
              ],
            }}
          >
            <span style={{ cursor: 'pointer' }}>
              <Avatar size="small" icon={<UserOutlined />} /> {user?.fullName}
            </span>
          </Dropdown>
        </Header>
        <Content style={{ margin: 16 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
```

### `src/layouts/LecturerLayout.tsx` (hai layout còn lại làm tương tự)
```tsx
import { AppShell } from './AppShell';

export function LecturerLayout() {
  return (
    <AppShell
      items={[
        { key: '/lecturer', label: 'Lớp phụ trách' },
        { key: '/lecturer/session', label: 'Buổi điểm danh' },
        { key: '/lecturer/presence', label: 'Timeline ra/vào' },
        { key: '/lecturer/enrollment', label: 'Đăng ký khuôn mặt' },
        { key: '/lecturer/camera-config', label: 'Cấu hình camera' },
        { key: '/lecturer/reports', label: 'Thống kê & báo cáo' },
      ]}
    />
  );
}
```

Menu Admin: Tổng quan · Tài khoản · Lớp học phần · Import sinh viên · Phân công giảng viên · Hồ sơ khuôn mặt · Audit Log.
Menu Sinh viên: Trang chính · Lịch sử điểm danh.

---

## 9. Router

### `src/app/router.tsx`
```tsx
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { RequireAuth, RequireRole } from './guards';
import { ROLE } from '@/shared/constants/roles';
import { AdminLayout } from '@/layouts/AdminLayout';
import { LecturerLayout } from '@/layouts/LecturerLayout';
import { StudentLayout } from '@/layouts/StudentLayout';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { ForbiddenPage } from '@/shared/components/ForbiddenPage';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { Placeholder } from '@/shared/components/Placeholder';

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/403', element: <ForbiddenPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/', element: <Navigate to="/login" replace /> },
      { path: '/change-password', element: <Placeholder title="Đổi mật khẩu (S-02)" /> },
      {
        element: <RequireRole allow={[ROLE.ADMIN]} />,
        children: [
          {
            path: '/admin',
            element: <AdminLayout />,
            children: [
              { index: true, element: <Placeholder title="Tổng quan (S-10)" /> },
              { path: 'accounts', element: <Placeholder title="Quản lý tài khoản (S-11)" /> },
              { path: 'classes', element: <Placeholder title="Lớp học phần (S-12)" /> },
              { path: 'import', element: <Placeholder title="Import sinh viên (S-13)" /> },
              { path: 'assignment', element: <Placeholder title="Phân công giảng viên (S-14)" /> },
              { path: 'face-profiles', element: <Placeholder title="Hồ sơ khuôn mặt (S-15)" /> },
              { path: 'audit-log', element: <Placeholder title="Audit Log (S-16)" /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole allow={[ROLE.LECTURER]} />,
        children: [
          {
            path: '/lecturer',
            element: <LecturerLayout />,
            children: [
              { index: true, element: <Placeholder title="Lớp phụ trách (S-20)" /> },
              { path: 'classes/:classId', element: <Placeholder title="Chi tiết lớp (S-21)" /> },
              { path: 'session', element: <Placeholder title="Mở buổi điểm danh (S-22)" /> },
              { path: 'session/:sessionId/recognition', element: <Placeholder title="Phiên nhận diện (S-23)" /> },
              { path: 'session/:sessionId/review', element: <Placeholder title="Đóng & xác nhận buổi (S-25)" /> },
              { path: 'presence', element: <Placeholder title="Timeline ra/vào (S-27)" /> },
              { path: 'enrollment', element: <Placeholder title="Đăng ký khuôn mặt (S-29)" /> },
              { path: 'camera-config', element: <Placeholder title="Cấu hình camera (S-30)" /> },
              { path: 'reports', element: <Placeholder title="Thống kê & báo cáo (S-31)" /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole allow={[ROLE.STUDENT]} />,
        children: [
          {
            path: '/student',
            element: <StudentLayout />,
            children: [
              { index: true, element: <Placeholder title="Trang chính (S-40)" /> },
              { path: 'history', element: <Placeholder title="Lịch sử điểm danh (S-41)" /> },
              { path: 'sessions/:sessionId', element: <Placeholder title="Chi tiết buổi (S-42)" /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
```

### `src/main.tsx`
```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Providers } from '@/app/providers';
import { router } from '@/app/router';
import 'antd/dist/reset.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </React.StrictMode>,
);
```

---

## 10. Đăng nhập giả lập (tạm thời)

`src/features/auth/pages/LoginPage.tsx`: 3 nút chọn role. Mỗi nút gọi `setSession` với user giả rồi `navigate(HOME_PATH[role])`.

Ở bước 6 sẽ thay bằng form email + mật khẩu gọi mock API. **Nhớ xóa 3 nút này trước khi demo.**

Vì `isBootstrapping` mặc định `true`, thêm vào `main.tsx` hoặc một `useEffect` trong `Providers`: nếu `hadSession()` là false thì gọi ngay `setBootstrapped()`, tránh app kẹt ở Spin.

---

## 11. Component phụ cần có

- `Placeholder`: nhận `title`, render `<Card><Typography.Title level={4}>{title}</Typography.Title><Empty description="Màn hình sẽ làm ở bước sau" /></Card>`
- `ForbiddenPage`: `<Result status="403" title="403" subTitle="Bạn không có quyền truy cập trang này." />` kèm nút về trang chính theo role.
- `NotFoundPage`: `<Result status="404" />`.
- `ErrorState`, `EmptyState`: dùng lại từ bước 5 trở đi.

---

## 12. Checklist nghiệm thu bước 3

- [ ] `npm run dev` mở được `https://localhost:5173`, trình duyệt không cảnh báo chứng chỉ
- [ ] Đăng nhập giả lập với role Giảng viên → vào `/lecturer`, menu đúng 6 mục
- [ ] Đang là Giảng viên, gõ `/admin/accounts` → ra trang 403, không phải trang trắng
- [ ] Đăng xuất → về `/login`, gõ lại `/lecturer` thì bị đẩy về `/login`
- [ ] Menu đang chọn được tô sáng đúng theo URL hiện tại
- [ ] Thu nhỏ cửa sổ xuống dưới 992px → sider tự thu, nội dung không vỡ
- [ ] Không có cảnh báo TypeScript, không dùng `any`
