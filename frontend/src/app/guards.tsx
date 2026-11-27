import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spin } from 'antd';
import { useBanToChuc } from '@/shared/hooks/useBanToChuc';
import { useAuthStore } from '@/shared/stores/authStore';
import type { Role } from '@/shared/constants/roles';
import { hasAnyRole, homePathOf } from '@/shared/utils/roles';

export function RequireAuth() {
  const { user, isBootstrapping, loggedOutOnPurpose } = useAuthStore();
  const location = useLocation();

  if (isBootstrapping) return <Spin fullscreen tip="Đang tải..." />;
  if (!user) return <Navigate to="/login" state={loggedOutOnPurpose ? undefined : { from: location }} replace />;
  return <Outlet />;
}

/**
 * Tai khoan dang dung mat khau tam do Admin cap lai thi chi di duoc toi man hinh
 * doi mat khau.
 *
 * DAY CHI LA GIAO DIEN. Cho chan that nam o server: moi endpoint tra 403
 * `PASSWORD_CHANGE_REQUIRED` tru bon duong toi thieu de doi mat khau (`mocks/session.ts`).
 * Guard nay chi de nguoi dung khong phai nhin mot man hinh day loi 403 roi tu
 * doan phai lam gi — no dan ho toi dung cho, chu khong bao ve du lieu.
 */
export function RequireFreshPassword() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (!user?.mustChangePassword) return <Outlet />;

  const duongDoiMatKhau = `${homePathOf(user)}/change-password`;
  if (location.pathname === duongDoiMatKhau) return <Outlet />;

  return <Navigate to={duongDoiMatKhau} replace />;
}

export function RequireRole({ allow }: { allow: Role[] }) {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  // Kiem "co chua" trong roles[] — vai tro cong don (CLAUDE.md muc 6).
  if (!hasAnyRole(user, allow)) return <Navigate to="/403" replace />;
  return <Outlet />;
}

/**
 * Khu `/organizer`: nguoi quan ly su kien, HOAC sinh vien la thanh vien ban to chuc cua it nhat mot su kien
 * (docs/09 muc 6). Chi la giao dien — may chu chan that.
 */
export function RequireBanToChuc() {
  const user = useAuthStore((s) => s.user);
  const { laBanToChuc, isLoading } = useBanToChuc();
  if (!user) return <Navigate to="/login" replace />;
  if (isLoading) return <Spin fullscreen tip="Đang tải..." />;
  if (!laBanToChuc) return <Navigate to="/403" replace />;
  return <Outlet />;
}
