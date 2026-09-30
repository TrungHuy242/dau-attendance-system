import { Flex, Typography } from 'antd';
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CheckCircleFilled,
  DisconnectOutlined,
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
import { FONT, FONT_SIZE_PUBLIC, LINE_HEIGHT, PALETTE, RADIUS, SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import type { BannerIcon, BannerTone, BannerView } from './bannerView';

/**
 * Co chu banner — bac "man hinh cong khai" cua design.md (chot 24/09/2026, CHI S-23):
 * - displayLg: ho ten + dau tich trong ACCEPTED / CHALLENGE_PENDING,
 * - displayMd: cau huong dan.
 * Doc duoc tu 1,5-2 m (dac ta muc 3). Gia tri tam, se chot sau khi dung thu 2 m.
 */
const { displayLg: CO_LON, displayMd: CO_VUA } = FONT_SIZE_PUBLIC;

/** Hai trang thai "co mot nguoi cu the dang dung truoc may" dung co lon. */
const laTrangThaiNguoi = (tone: BannerTone) => tone === 'success' || tone === 'main';

const MAU: Record<BannerTone, { bg: string; border: string; icon: string }> = {
  neutral: { bg: PALETTE.bgMuted, border: PALETTE.border, icon: PALETTE.textSecondary },
  warning: { bg: PALETTE.warningBg, border: PALETTE.warningBorder, icon: PALETTE.warning },
  error: { bg: PALETTE.errorBg, border: PALETTE.errorBorder, icon: PALETTE.error },
  // "Chinh" (thu thach): nen TRANG, chi vien va bieu tuong mang mau chinh (xanh DAU) —
  // mau chinh khong duoc to nen lon (CLAUDE.md muc 11).
  main: { bg: PALETTE.bgContainer, border: PALETTE.primaryBorder, icon: PALETTE.primary },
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
  offline: DisconnectOutlined,
};

export function RecognitionBanner({ view }: { view: BannerView }) {
  const mau = MAU[view.tone];
  const Icon = BIEU_TUONG[view.icon];
  const coBieuTuong = laTrangThaiNguoi(view.tone) ? CO_LON : CO_VUA;
  const chu = { fontSize: CO_VUA, lineHeight: LINE_HEIGHT.heading };
  const ten = { fontSize: CO_LON };
  /**
   * Mot CUM khong duoc xuong dong o giua: "Da diem / danh", "quay dau / sang trai"
   * doc tu 2 m kho hon han. Chi cho ngat o cho tu nhien (dau cham giua, gach ngang).
   */
  const cum = { whiteSpace: 'nowrap' } as const;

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
        // Chieu cao CO DINH theo co lon nhat: banner doi trang thai lien tuc, doi cao
        // theo no thi ca man hinh nhay len xuong moi lan.
        minHeight: CO_LON * LINE_HEIGHT.heading + SPACE.lg * 2,
      }}
    >
      <Icon style={{ fontSize: coBieuTuong, color: mau.icon, flexShrink: 0 }} />

      <Typography.Text style={chu}>
        {view.tone === 'main' && view.name ? (
          <>
            {L.bannerGreeting} <strong style={ten}>{view.name}</strong> — <span style={cum}>{view.text}</span>
          </>
        ) : view.tone === 'success' && view.name ? (
          <>
            <strong style={ten}>{view.name}</strong>
            {' · '}
            <span style={{ fontFamily: FONT.mono, ...cum }}>{view.maskedCode}</span>
            {/* Chu "Da diem danh" xuong dong rieng — khong con dau "·" treo o cuoi dong tren. */}
            <span style={{ ...cum, display: 'block' }}>{view.text}</span>
          </>
        ) : view.tone === 'info' && view.name ? (
          <>
            <strong>{view.name}</strong> <span style={cum}>{view.text}</span>
          </>
        ) : (
          view.text
        )}
      </Typography.Text>
    </Flex>
  );
}
