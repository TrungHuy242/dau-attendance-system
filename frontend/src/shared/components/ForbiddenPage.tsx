import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';
import { homePathOf } from '@/shared/utils/roles';
import { useAuthStore } from '@/shared/stores/authStore';

export function ForbiddenPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const homePath = user ? homePathOf(user) : '/login';

  return (
    <Result
      status="403"
      title="403"
      subTitle="Bạn không có quyền truy cập trang này."
      extra={
        <Button type="primary" onClick={() => navigate(homePath, { replace: true })}>
          Về trang chính
        </Button>
      }
    />
  );
}
