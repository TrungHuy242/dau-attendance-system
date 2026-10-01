import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';
import { homePathOf } from '@/shared/utils/roles';
import { useAuthStore } from '@/shared/stores/authStore';

export function NotFoundPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const homePath = user ? homePathOf(user) : '/login';

  return (
    <Result
      status="404"
      title="404"
      subTitle="Không tìm thấy trang bạn yêu cầu."
      extra={
        <Button type="primary" onClick={() => navigate(homePath, { replace: true })}>
          Về trang chính
        </Button>
      }
    />
  );
}
