import { Tag } from 'antd';
import { CheckCircleOutlined, ClockCircleOutlined, TeamOutlined } from '@ant-design/icons';
import type { ComponentType, CSSProperties } from 'react';
import { REGISTRATION_STATE_LABEL, type RegistrationState } from '@/shared/constants/events';
import { useNow } from '@/shared/hooks/useNow';
import type { Event } from '@/shared/schemas';
import { PALETTE } from '@/shared/theme/tokens';
import { registrationState } from '@/shared/utils/events';

/**
 * Nhan tinh trang dang ky TINH RA (`registrationState`). "Dang nhan dang ky" tone trung tinh;
 * "Het han dang ky" / "Da du cho" dung dai mau am — danh rieng cho canh bao (CLAUDE.md muc 11).
 * Kem icon + chu, in den trang van doc duoc. Nhap / da ket thuc: khong hien gi.
 */
const KIEU: Record<RegistrationState, { icon: ComponentType<{ style?: CSSProperties }>; mau: CSSProperties }> = {
  OPEN: { icon: CheckCircleOutlined, mau: { color: PALETTE.slate, background: PALETTE.slateBg, borderColor: PALETTE.slateBorder } },
  DEADLINE_PASSED: {
    icon: ClockCircleOutlined,
    mau: { color: PALETTE.warning, background: PALETTE.warningBg, borderColor: PALETTE.warningBorder },
  },
  FULL: { icon: TeamOutlined, mau: { color: PALETTE.warning, background: PALETTE.warningBg, borderColor: PALETTE.warningBorder } },
};

export function RegistrationStateTag({ event }: { event: Event }) {
  const now = useNow();
  const tt = registrationState(event, now);
  if (!tt) return null;
  const { icon: Icon, mau } = KIEU[tt];
  return (
    <Tag icon={<Icon />} style={{ ...mau, marginInlineEnd: 0 }}>
      {REGISTRATION_STATE_LABEL[tt]}
    </Tag>
  );
}
