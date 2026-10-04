import type { ReactNode } from 'react';
import { Card, Flex, Layout, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/shared/components/BrandMark';
import { HEADER_HEIGHT } from '@/shared/theme/antdTheme';
import { PALETTE, SPACE } from '@/shared/theme/tokens';
import { AUTH_LINK_LABEL as L } from '../constants/labels';

/** Be ngang khung. Nam ngoai thang SPACE vi day la kich thuoc bo cuc. */
const CARD_WIDTH = 440;

/**
 * Khung chung cua Dang nhap, Tao tai khoan, Xac nhan email: dai header xanh DAU toan chieu
 * rong, logo ben trai — giong trang dang nhap cua cong truong (design.md muc 2.0). KHONG dung
 * anh chup nguoi that lam nen.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Flex align="center" justify="space-between" style={{ background: PALETTE.dauBlue, height: HEADER_HEIGHT, paddingInline: SPACE.lg }}>
        <BrandMark />
        <Link to="/events" style={{ color: PALETTE.onDauBlue, whiteSpace: 'nowrap' }}>
          {L.publicEvents}
        </Link>
      </Flex>
      <Flex align="center" justify="center" style={{ flex: 1, padding: SPACE.base }}>
        <Card style={{ width: CARD_WIDTH, maxWidth: '100%' }}>
          <Typography.Title level={3} style={{ marginTop: 0, marginBottom: SPACE.xs }}>
            {title}
          </Typography.Title>
          {subtitle ? (
            <Typography.Paragraph type="secondary" style={{ marginBottom: SPACE.lg }}>
              {subtitle}
            </Typography.Paragraph>
          ) : null}
          {children}
        </Card>
      </Flex>
    </Layout>
  );
}
