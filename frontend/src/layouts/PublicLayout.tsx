import { Button, Layout } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandMark } from '@/shared/components/BrandMark';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useAuthStore } from '@/shared/stores/authStore';
import { SPACE } from '@/shared/theme/tokens';
import { homePathOf } from '@/shared/utils/roles';

const { Header, Content } = Layout;

/** Be rong noi dung trang cong khai — doc thoai mai tren man rong, khong keo dai het man. */
const NOI_DUNG_WIDTH = 1080;
const MAN_HEP = '(max-width: 767.98px)';

/**
 * Khung trang CONG KHAI (MH-05, MH-06): khong can dang nhap. Header xanh DAU nhu moi man
 * (design.md muc 2.0). Chua dang nhap: nut Dang nhap, mang theo `from` de
 * dang nhap xong quay lai dung trang dang xem. Da dang nhap: loi ve khu vuc cua minh.
 */
export function PublicLayout() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const navigate = useNavigate();
  const hep = useMediaQuery(MAN_HEP);

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md }}>
        <Link to="/events" aria-label="Sự kiện" style={{ minWidth: 0, display: 'flex' }}>
          <BrandMark />
        </Link>
        {user ? (
          <Button icon={<UserOutlined />} onClick={() => navigate(homePathOf(user))}>
            {hep ? null : 'Trang của tôi'}
          </Button>
        ) : (
          // Khong co "Tao tai khoan": tai khoan nguoi cua truong do nha truong cap (BR-44, docs/06).
          <Button onClick={() => navigate('/login', { state: { from: location } })}>Đăng nhập</Button>
        )}
      </Header>
      <Content style={{ padding: SPACE.base }}>
        <div style={{ maxWidth: NOI_DUNG_WIDTH, marginInline: 'auto' }}>
          <Outlet />
        </div>
      </Content>
    </Layout>
  );
}
