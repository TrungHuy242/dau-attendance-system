import type { ReactNode } from 'react';
import { Card, Flex, Grid, Layout, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/shared/components/BrandMark';
import { APP_FOOTER, APP_NAME, APP_TAGLINE } from '@/shared/constants/brand';
import { HEADER_HEIGHT } from '@/shared/theme/antdTheme';
import { FONT_SIZE, LINE_HEIGHT, PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';
import { AUTH_LINK_LABEL as L } from '../constants/labels';

/** Be ngang khung. Nam ngoai thang SPACE vi day la kich thuoc bo cuc. */
const CARD_WIDTH = 440;
/** Phan the dang nhap de len dai xanh: du thay the "noi" tren dai ma khong che mat ten ung dung. */
const CARD_OVERLAP = SPACE.xxl;

/**
 * Khung trang Dang nhap (24/11/2026, lam lai theo nhan dien DAU):
 * - header xanh DAU toan chieu rong, logo ben trai — giong cong truong (design.md muc 2.0);
 * - ngay duoi la DAI DAU TRANG xanh DAU mang ten ung dung + mot dong gioi thieu. Day la ngoai le
 *   co chu dich duy nhat cua quy tac "mau chinh duoi 5%" (CLAUDE.md muc 11, design.md muc 2.0);
 * - the dang nhap vien hairline de len mep duoi dai, KHONG do bong (Cobalt cam do bong tao chieu sau);
 * - chan trang ghi dung tu cach do an, khong gia lam trang chinh thuc cua truong.
 * KHONG dung anh chup nguoi that lam nen.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  const man = Grid.useBreakpoint();
  const hep = !man.sm;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Flex
        align="center"
        justify="space-between"
        gap={SPACE.base}
        style={{ background: PALETTE.dauBlue, height: HEADER_HEIGHT, paddingInline: hep ? SPACE.base : SPACE.lg }}
      >
        <BrandMark />
        <Link to="/events" style={{ color: PALETTE.onDauBlue, whiteSpace: 'nowrap' }}>
          {L.publicEvents}
        </Link>
      </Flex>

      <div
        style={{
          background: PALETTE.dauBlue,
          paddingTop: hep ? SPACE.xl : SPACE.xxl,
          paddingBottom: CARD_OVERLAP + (hep ? SPACE.lg : SPACE.xl),
          paddingInline: SPACE.base,
          textAlign: 'center',
        }}
      >
        <Typography.Title
          level={1}
          style={{
            color: PALETTE.onDauBlue,
            margin: 0,
            fontSize: hep ? FONT_SIZE.xl : FONT_SIZE.xxl,
            lineHeight: LINE_HEIGHT.heading,
            fontWeight: 600,
          }}
        >
          {APP_NAME}
        </Typography.Title>
        <Typography.Paragraph
          style={{ color: PALETTE.onDauBlue, margin: 0, marginTop: SPACE.sm, fontSize: hep ? FONT_SIZE.base : FONT_SIZE.lg }}
        >
          {APP_TAGLINE}
        </Typography.Paragraph>
      </div>

      <Flex vertical align="center" style={{ flex: 1, paddingInline: SPACE.base, paddingBottom: SPACE.xl }}>
        <Card style={{ width: CARD_WIDTH, maxWidth: '100%', marginTop: -CARD_OVERLAP }}>
          <Typography.Title level={2} style={{ marginTop: 0, marginBottom: subtitle ? SPACE.xs : SPACE.lg, fontSize: FONT_SIZE.xl }}>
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

      <Typography.Paragraph
        type="secondary"
        style={{
          textAlign: 'center',
          fontSize: FONT_SIZE.xs,
          margin: 0,
          padding: SPACE.base,
          borderTop: `${STROKE.hairline}px solid ${PALETTE.border}`,
        }}
      >
        {APP_FOOTER}
      </Typography.Paragraph>
    </Layout>
  );
}
