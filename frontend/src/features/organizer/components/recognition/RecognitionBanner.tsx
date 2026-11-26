import { Flex, Typography } from 'antd';
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CheckCircleFilled,
  DisconnectOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  EyeOutlined,
  HistoryOutlined,
  IdcardOutlined,
  InfoCircleOutlined,
  LockOutlined,
  LoginOutlined,
  LogoutOutlined,
  PauseCircleOutlined,
  QuestionCircleOutlined,
  ScanOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import type { ComponentType } from 'react';
import { FONT_SIZE, FONT_SIZE_PUBLIC, LINE_HEIGHT, PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import type { BannerIcon, BannerTone, BannerView } from './bannerView';

/**
 * Co chu banner — bac "man hinh cong khai" cua design.md (chot 24/09/2026, CHI MH-23):
 * - displayLg: ho ten + dau tich trong ACCEPTED / CHALLENGE_PENDING,
 * - displayMd: cau huong dan.
 * Doc duoc tu 1,5-2 m. Gia tri tam, se chot sau khi dung thu 2 m.
 */
const { displayLg: CO_LON, displayMd: CO_VUA } = FONT_SIZE_PUBLIC;
/**
 * Bo cuc doc tren dien thoai: nguoi tham gia dung cach may ~0,5 m, man hinh rong ~390px.
 * Bac "man hinh cong khai" se tran — dung hai bac lon nhat cua thang chu thuong.
 */
const CO_GON = { lon: FONT_SIZE.xxl, vua: FONT_SIZE.xl } as const;

/** Cac trang thai "co mot nguoi cu the dang dung truoc may" dung co lon. */
const laTrangThaiNguoi = (v: BannerView) => v.tone === 'success' || v.tone === 'main' || v.icon === 'verify';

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
  blink: EyeOutlined,
  turnLeft: ArrowLeftOutlined,
  turnRight: ArrowRightOutlined,
  liveness: ExclamationCircleOutlined,
  success: CheckCircleFilled,
  checkedOut: LogoutOutlined,
  reentered: LoginOutlined,
  already: ClockCircleOutlined,
  alreadyOut: HistoryOutlined,
  notCheckedIn: InfoCircleOutlined,
  verify: IdcardOutlined,
  paused: PauseCircleOutlined,
  locked: LockOutlined,
  offline: DisconnectOutlined,
};

export function RecognitionBanner({ view, compact = false }: { view: BannerView; compact?: boolean }) {
  const mau = MAU[view.tone];
  const Icon = BIEU_TUONG[view.icon];
  const lon = compact ? CO_GON.lon : CO_LON;
  const vua = compact ? CO_GON.vua : CO_VUA;
  const dem = compact ? SPACE.base : SPACE.lg;
  const coBieuTuong = laTrangThaiNguoi(view) ? lon : vua;
  const chu = { fontSize: vua, lineHeight: LINE_HEIGHT.heading, minWidth: 0 };
  const ten = { fontSize: lon };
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
        border: `${STROKE.hairline}px solid ${mau.border}`,
        borderRadius: RADIUS.lg,
        padding: dem,
        // Chieu cao CO DINH theo co lon nhat: banner doi trang thai lien tuc, doi cao
        // theo no thi ca man hinh nhay len xuong moi lan.
        minHeight: lon * LINE_HEIGHT.heading + dem * 2,
      }}
    >
      <Icon style={{ fontSize: coBieuTuong, color: mau.icon, flexShrink: 0 }} />

      <Typography.Text style={chu}>
        {(view.tone === 'main' || view.icon === 'verify') && view.name ? (
          <>
            {L.bannerGreeting} <strong style={ten}>{view.name}</strong> —{' '}
            {/* Loi nhac xuat trinh giay to dai hon loi nhac thu thach: DUOC xuong dong, man 390px se tran. */}
            <span style={view.icon === 'verify' ? undefined : cum}>{view.text}</span>
          </>
        ) : view.tone === 'success' && view.name ? (
          <>
            <strong style={{ ...ten, display: 'block' }}>{view.name}</strong>
            {/* Don vi dong rieng, DUOC xuong dong: ten khoa / truong dai, man hep se tran. */}
            <span style={{ display: 'block' }}>{view.organization}</span>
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
