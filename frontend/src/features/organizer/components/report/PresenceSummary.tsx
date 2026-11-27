import { Flex } from 'antd';
import { ClockCircleOutlined, LoginOutlined, LogoutOutlined, QuestionCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { EARLY_LEAVE_MINUTES } from '@/shared/constants/attendance';
import type { EventReportSummary } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { dinhDangThoiLuong } from '@/shared/utils/thoiLuong';
import { REPORT_LABEL as L } from '../../constants/labels';
import { TheSo } from './TheSo';

/**
 * The so ra / vao cua MH-25 (docs/09 muc 5). Moi the co bieu tuong + chu — khong phan biet chi bang mau.
 * Truong thieu (du lieu cu) hien "—".
 */
/** Thieu truong (du lieu cu / may chu cu) -> "—", khong bia so 0. */
const so = (v: number | undefined) => (v === undefined ? '—' : String(v));

export function PresenceSummary({ s }: { s: EventReportSummary }) {
  const coMat = s.presentCount;
  const pct = s.minPresencePercent ?? null;
  return (
    <Flex gap={SPACE.base} wrap aria-label={L.presenceTitle}>
      <TheSo icon={<LoginOutlined />} nhan={L.insideLabel} so={so(s.insideCount)} chu={`${coMat} người có mặt`} />
      <TheSo icon={<LogoutOutlined />} nhan={L.checkedOutLabel} so={so(s.checkedOutCount)} chu={L.presenceTitle} />
      <TheSo icon={<WarningOutlined />} nhan={L.earlyLeaveLabel} so={so(s.earlyLeaveCount)} chu={L.earlyLeaveHint(EARLY_LEAVE_MINUTES)} />
      <TheSo icon={<QuestionCircleOutlined />} nhan={L.noCheckoutLabel} so={so(s.noCheckoutCount)} chu={L.noCheckoutHint} />
      <TheSo
        icon={<ClockCircleOutlined />}
        nhan={L.avgPresenceLabel}
        so={s.avgPresenceSeconds === undefined ? '—' : dinhDangThoiLuong(s.avgPresenceSeconds)}
        chu={pct === null ? `${coMat} người có mặt` : s.enoughPresenceCount == null ? L.enoughPending : `${L.enoughLabel(pct)}: ${s.enoughPresenceCount}/${coMat}`}
      />
    </Flex>
  );
}
