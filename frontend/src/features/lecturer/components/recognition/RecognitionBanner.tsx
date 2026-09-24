import { Flex, Typography } from 'antd';
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  EyeOutlined,
  LockOutlined,
  PauseCircleOutlined,
  QuestionCircleOutlined,
  ScanOutlined,
  StopOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import type { ComponentType } from 'react';
import { FONT, FONT_SIZE, LINE_HEIGHT, PALETTE, RADIUS, SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import type { BannerIcon, BannerTone, BannerView } from './bannerView';

/**
 * CO CHU BANNER — MOT cho duy nhat, CHO QUYET DINH.
 *
 * Dac ta S-23 muc 3 doi chu "doc duoc tu 1,5-2 m"; design.md chot thang 6 bac,
 * "khong them", bac lon nhat 24px — qua nho cho 2 m. Tam dung bac lon nhat co san
 * va bao lai; doi o day la doi ca banner.
 */
const CO_CHU_BANNER = FONT_SIZE.xxl;
/** Dau tich "chiem phan lon banner" (muc 7) — gap doi co chu, theo cung mot goc. */
const CO_BIEU_TUONG = CO_CHU_BANNER * 2;

const MAU: Record<BannerTone, { bg: string; border: string; icon: string }> = {
  neutral: { bg: PALETTE.bgMuted, border: PALETTE.border, icon: PALETTE.textSecondary },
  warning: { bg: PALETTE.warningBg, border: PALETTE.warningBorder, icon: PALETTE.warning },
  error: { bg: PALETTE.errorBg, border: PALETTE.errorBorder, icon: PALETTE.error },
  // "Chinh" (thu thach): nen TRANG, chi vien va bieu tuong mang mau accent — accent
  // khong duoc to nen lon (CLAUDE.md muc 11).
  main: { bg: PALETTE.bgContainer, border: PALETTE.accentBorder, icon: PALETTE.accent },
  success: { bg: PALETTE.successBg, border: PALETTE.successBorder, icon: PALETTE.success },
  // ALREADY_RECORDED: trung tinh, KHONG xanh nhu thanh cong (CLAUDE.md muc 8).
  info: { bg: PALETTE.slateBg, border: PALETTE.slateBorder, icon: PALETTE.slate },
};

/** Moi trang thai mot HINH bieu tuong khac nhau — doc duoc khi in den trang. */
const BIEU_TUONG: Record<BannerIcon, ComponentType<{ style?: React.CSSProperties }>> = {
  idle: ScanOutlined,
  multiple: TeamOutlined,
  low: QuestionCircleOutlined,
  notInClass: StopOutlined,
  blink: EyeOutlined,
  turnLeft: ArrowLeftOutlined,
  turnRight: ArrowRightOutlined,
  liveness: ExclamationCircleOutlined,
  success: CheckCircleFilled,
  already: ClockCircleOutlined,
  paused: PauseCircleOutlined,
  locked: LockOutlined,
};

export function RecognitionBanner({ view }: { view: BannerView }) {
  const mau = MAU[view.tone];
  const Icon = BIEU_TUONG[view.icon];
  const chu = { fontSize: CO_CHU_BANNER, lineHeight: LINE_HEIGHT.heading };

  return (
    <Flex
      role="status"
      aria-live="polite"
      align="center"
      gap={SPACE.base}
      style={{
        background: mau.bg,
        border: `1px solid ${mau.border}`,
        borderRadius: RADIUS.lg,
        padding: SPACE.lg,
        minHeight: CO_BIEU_TUONG + SPACE.lg * 2,
      }}
    >
      <Icon style={{ fontSize: CO_BIEU_TUONG, color: mau.icon, flexShrink: 0 }} />

      <Typography.Text style={chu}>
        {view.tone === 'main' && view.name ? (
          <>
            {L.bannerGreeting} <strong>{view.name}</strong> — {view.text}
          </>
        ) : view.tone === 'success' && view.name ? (
          <>
            <strong>{view.name}</strong>
            {' · '}
            <span style={{ fontFamily: FONT.mono }}>{view.maskedCode}</span>
            {' · '}
            {view.text}
          </>
        ) : view.tone === 'info' && view.name ? (
          <>
            <strong>{view.name}</strong> {view.text}
          </>
        ) : (
          view.text
        )}
      </Typography.Text>
    </Flex>
  );
}
