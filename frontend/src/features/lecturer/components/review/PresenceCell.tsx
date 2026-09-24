import { Flex, Skeleton, Typography } from 'antd';
import type { PresenceSummary } from '@/shared/schemas';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { REVIEW_LABEL as L } from '../../constants/labels';

/** Du lieu cot thoi luong, tu `GET /sessions/:id/presence` (summary). */
export interface PresenceView {
  byStudent: Map<string, PresenceSummary> | undefined;
  isPending: boolean;
  isError: boolean;
}

/**
 * BR-29 — thoi luong co mat UOC TINH kem so su kien GV da hieu chinh. Luon hien
 * so hieu chinh, ke ca 0: nguoi doc can biet con so nay da duoc ai dong vao chua.
 * BR-24 — chi de GV doc, KHONG dung de dien san so tiet vang.
 */
export function PresenceCell({ studentId, view }: { studentId: string; view: PresenceView }) {
  if (view.isPending) return <Skeleton.Input active size="small" />;
  // Loi thi bao o dong phia tren bang, kem nut thu lai — khong lap lai o 88 o.
  if (view.isError) return <Typography.Text type="secondary">—</Typography.Text>;

  const s = view.byStudent?.get(studentId);
  if (!s) return <Typography.Text type="secondary">{L.presenceNone}</Typography.Text>;
  return (
    <Flex vertical gap={SPACE.xs} align="flex-end">
      <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>
        {L.presenceValue(s.presenceMinutes)}
      </span>
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
        {L.presenceCorrected(s.correctedEventCount)}
      </Typography.Text>
    </Flex>
  );
}
