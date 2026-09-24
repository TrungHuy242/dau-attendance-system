import { Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { ATTENDANCE_STATUS_LABEL, type AttendanceStatus } from '@/shared/constants/attendance';
import type { AttendanceRecord, Session } from '@/shared/schemas';
import { FONT } from '@/shared/theme/tokens';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { PresenceCell, type PresenceView } from './PresenceCell';
import { SOURCE_CELL_WIDTH, SourceCell } from './SourceCell';

export const mono = (value: string | number) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
);

export const gachNgang = <Typography.Text type="secondary">—</Typography.Text>;

/**
 * Cot chung cho ca ba che do (dang mo / da dong / da xac nhan).
 * MSSV DAY DU — khac S-23: day la man hinh rieng cua GV (S23_spec muc 2 chi che o S-23).
 */
export function baseColumns(session: Session, presence: PresenceView): ColumnsType<AttendanceRecord> {
  const cot: ColumnsType<AttendanceRecord> = [
    {
      title: L.studentCode,
      dataIndex: 'studentCode',
      key: 'studentCode',
      sorter: (a, b) => a.studentCode.localeCompare(b.studentCode),
      defaultSortOrder: 'ascend',
      render: (code: string) => mono(code),
    },
    {
      title: L.fullName,
      dataIndex: 'fullName',
      key: 'fullName',
      sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi'),
    },
    {
      title: L.status,
      dataIndex: 'status',
      key: 'status',
      sorter: (a, b) => a.status.localeCompare(b.status),
      // Buoi 88 SV ma chi vai nguoi vang: loc de GV tim ngay dong can nhap / diem danh thu cong.
      filters: (Object.keys(ATTENDANCE_STATUS_LABEL) as AttendanceStatus[]).map((k) => ({
        text: ATTENDANCE_STATUS_LABEL[k],
        value: k,
      })),
      onFilter: (value, r) => r.status === value,
      render: (_, r) => <AttendanceStatusTag status={r.status} />,
    },
    {
      title: L.source,
      key: 'source',
      width: SOURCE_CELL_WIDTH,
      render: (_, r) => <SourceCell r={r} />,
    },
    {
      title: L.recordedAt,
      dataIndex: 'recordedAt',
      key: 'recordedAt',
      render: (v: string | null) => (v ? mono(dayjs(v).format('HH:mm')) : gachNgang),
    },
  ];

  /**
   * CHI khi buoi co bat theo doi ra/vao. Doc tu `summary` cua endpoint ra/vao (BR-29:
   * kem so su kien da hieu chinh), khong tu `record.presenceMinutes` — truong do
   * khong mang so hieu chinh. "uoc tinh" nam ngay trong tieu de cot (CLAUDE.md muc 8).
   */
  if (session.presenceTrackingEnabled) {
    cot.push({
      title: L.presence,
      key: 'presence',
      align: 'right',
      render: (_, r) => <PresenceCell studentId={r.studentId} view={presence} />,
    });
  }
  return cot;
}
