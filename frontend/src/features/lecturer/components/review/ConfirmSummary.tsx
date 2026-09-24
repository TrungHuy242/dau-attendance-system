import { Flex, Typography } from 'antd';
import type { AttendanceRecord, ConfirmSessionRecord } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { mono } from './reviewColumns';
import { summarize, totalAbsentPeriods } from './reviewLogic';

/** Noi dung hop thoai xac nhan: GV thay dung con so se bi chot truoc khi bam. */
export function ConfirmSummary({ records, rows }: { records: AttendanceRecord[]; rows: ConfirmSessionRecord[] }) {
  const s = summarize(records);
  return (
    <Flex vertical gap={SPACE.sm}>
      <Typography.Text>{L.confirmSummary}</Typography.Text>
      <ul style={{ margin: 0, paddingInlineStart: SPACE.lg }}>
        <li>
          {L.present} {mono(`${s.present}/${s.total}`)} — {L.byFace} {mono(s.byFace)} · {L.byManual}{' '}
          {mono(s.byManual)}
        </li>
        <li>
          {L.absent} {mono(s.absent)}
        </li>
        <li>
          {L.totalAbsentPeriods} {mono(totalAbsentPeriods(rows))}
        </li>
      </ul>
      <Typography.Text type="secondary">{L.confirmAfter}</Typography.Text>
    </Flex>
  );
}
