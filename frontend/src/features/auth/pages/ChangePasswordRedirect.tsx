import { Navigate } from 'react-router-dom';
import { HOME_PATH } from '@/shared/constants/roles';
import { useAuthStore } from '@/shared/stores/authStore';

/**
 * Duong cu `/change-password` tu buoc 3.
 *
 * Giu lai chu khong xoa: duong nay co the da nam trong bookmark cua ai do, hoac
 * trong mot duong dan cu con luu dau do. Xoa han thi nguoi dung gap trang 404
 * ma khong hieu vi sao.
 *
 * Chuyen sang route con cua dung vai tro, de man hinh doi mat khau nam trong
 * layout cua ho. `replace` de nut Quay lai khong dua ho tro ve day roi bi day
 * di mot vong nua.
 */
export function ChangePasswordRedirect() {
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`${HOME_PATH[user.role]}/change-password`} replace />;
}
