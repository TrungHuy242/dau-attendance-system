import { Flex, Typography } from 'antd';
import { SourceTag } from '@/shared/components/SourceTag';
import { MANUAL_REASON_LABEL } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { REVIEW_LABEL as L } from '../../constants/labels';

/** Do rong co dinh cho o nguon — du cho "Thu cong" + mot dong ly do ngan. */
export const SOURCE_CELL_WIDTH = 280;

/**
 * Nguon: nhan Khuon mat / Thu cong (4 kenh — sac do, do sang, vien lien/dut, icon,
 * xem SourceTag), va voi Thu cong thi them NGUYEN NHAN + LY DO ngay ben duoi.
 * CLAUDE.md muc 8: nguon thu cong phai ro rang, khong chi mot cai nhan.
 */
export function SourceCell({ r }: { r: AttendanceRecord }) {
  if (!r.source) return <Typography.Text type="secondary">{L.notRecorded}</Typography.Text>;
  return (
    <Flex vertical gap={SPACE.xs} align="flex-start">
      <SourceTag source={r.source} />
      {r.manualReason ? (
        <Typography.Text
          type="secondary"
          style={{ fontSize: FONT_SIZE.xs, maxWidth: SOURCE_CELL_WIDTH }}
          ellipsis={{ tooltip: r.reasonNote ?? undefined }}
        >
          {MANUAL_REASON_LABEL[r.manualReason]}
          {r.reasonNote ? ` · ${r.reasonNote}` : ''}
        </Typography.Text>
      ) : null}
    </Flex>
  );
}
