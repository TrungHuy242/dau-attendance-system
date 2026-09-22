import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spin } from 'antd';
import { useAuthStore } from '@/shared/stores/authStore';
import { HOME_PATH, type Role } from '@/shared/constants/roles';

export function RequireAuth() {
  const { user, isBootstrapping } = useAuthStore();
  const location = useLocation();

  if (isBootstrapping) return <Spin fullscreen tip="Đang tải..." />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return <Outlet />;
}

/**
 * Tai khoan dang dung mat khau tam do Admin cap lai thi chi di duoc toi man hinh
 * doi mat khau.
 *
 * DAY CHI LA GIAO DIEN. Cho chan that nam o server: moi endpoint tra 403
 * `PASSWORD_CHANGE_REQUIRED` tru bon duong toi thieu (STEP5 Phu luc A.4.1).
 * Guard nay chi de nguoi dung khong phai nhin mot man hinh day loi 403 roi tu
 * doan phai lam gi — no dan ho toi dung cho, chu khong bao ve du lieu.
 */
export function RequireFreshPassword() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (!user?.mustChangePassword) return <Outlet />;

  const duongDoiMatKhau = `${HOME_PATH[user.role]}/change-password`;
  if (location.pathname === duongDoiMatKhau) return <Outlet />;

  return <Navigate to={duongDoiMatKhau} replace />;
}

export function RequireRole({ allow }: { allow: Role[] }) {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (!allow.includes(user.role)) return <Navigate to="/403" replace />;
  return <Outlet />;
}
