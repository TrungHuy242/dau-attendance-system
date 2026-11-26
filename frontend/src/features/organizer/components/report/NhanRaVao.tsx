import { Flex, Tag, Typography } from 'antd';
import { CheckOutlined, QuestionCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { ATTENDANCE_STATUS } from '@/shared/constants/attendance';
import type { EventReportRow } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { REPORT_LABEL as L } from '../../constants/labels';

const gach = <Typography.Text type="secondary">—</Typography.Text>;

/** Nhan ra / vao: BIEU TUONG + CHU, mau am chi cho "Ve som" (canh bao, CLAUDE.md muc 11). */
export function NhanRaVao({ r }: { r: EventReportRow }) {
  if (r.status !== ATTENDANCE_STATUS.PRESENT) return gach;
  const nhan = [
    r.earlyLeave ? (
      <Tag key="som" color="warning" icon={<WarningOutlined />}>
        {L.earlyLeaveLabel}
      </Tag>
    ) : null,
    r.noCheckout ? (
      <Tag key="khong" icon={<QuestionCircleOutlined />}>
        {L.noCheckoutLabel}
      </Tag>
    ) : null,
    r.enoughPresence === true ? (
      <Tag key="du" icon={<CheckOutlined />}>
        {L.enoughYes}
      </Tag>
    ) : null,
    r.enoughPresence === false ? (
      <Tag key="thieu" color="warning" icon={<WarningOutlined />}>
        {L.enoughNo}
      </Tag>
    ) : null,
  ].filter(Boolean);
  return nhan.length ? <Flex gap={SPACE.xs} wrap>{nhan}</Flex> : gach;
}

