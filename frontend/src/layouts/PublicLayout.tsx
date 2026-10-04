import { Button, Flex, Layout } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandMark } from '@/shared/components/BrandMark';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useAuthStore } from '@/shared/stores/authStore';
import { PALETTE, SPACE } from '@/shared/theme/tokens';
import { homePathOf } from '@/shared/utils/roles';

const { Header, Content } = Layout;

/** Be rong noi dung trang cong khai — doc thoai mai tren man rong, khong keo dai het man. */
const NOI_DUNG_WIDTH = 1080;
const MAN_HEP = '(max-width: 767.98px)';

/**
 * Khung trang CONG KHAI (MH-05, MH-06): khong can dang nhap. Header xanh DAU nhu moi man
 * (design.md muc 2.0). Chua dang nhap: nut Dang nhap / Tao tai khoan, mang theo `from` de
 * dang nhap xong quay lai dung trang dang xem. Da dang nhap: loi ve khu vuc cua minh.
 */
export function PublicLayout() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const navigate = useNavigate();
  const hep = useMediaQuery(MAN_HEP);
  const mauChu = PALETTE.onDauBlue;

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
          <Flex gap={SPACE.sm} align="center">
            <Link to="/login" state={{ from: location }} style={{ color: mauChu, whiteSpace: 'nowrap' }}>
              Đăng nhập
            </Link>
            {hep ? null : (
              <Button onClick={() => navigate('/register', { state: { from: location } })}>Tạo tài khoản</Button>
            )}
          </Flex>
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
