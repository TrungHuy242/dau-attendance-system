import { Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { ATTENDANCE_STATUS_LABEL, type AttendanceStatus } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { FONT } from '@/shared/theme/tokens';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { SOURCE_CELL_WIDTH, SourceCell } from './SourceCell';

export const mono = (value: string | number) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
);

/** Cot don vi: du cho "Khoa Kien truc, DH Kien truc Da Nang" tren hai dong. */
const ORG_CELL_WIDTH = 220;

export const gachNgang = <Typography.Text type="secondary">—</Typography.Text>;

/**
 * Cot chung cho ca ba che do (dang mo / da dong / da xac nhan).
 * Man hinh RIENG cua nguoi quan ly nen hien them MSSV (khach ngoai truong khong co).
 */
export function baseColumns(): ColumnsType<AttendanceRecord> {
  return [
    {
      title: L.fullName,
      dataIndex: 'fullName',
      key: 'fullName',
      sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi'),
      defaultSortOrder: 'ascend',
    },
    // Be rong co dinh -> ten khoa / truong dai XUONG DONG thay vi day bang tran ngang (cot thao tac bi cat).
    { title: L.organization, dataIndex: 'organization', key: 'organization', width: ORG_CELL_WIDTH },
    {
      title: L.studentCode,
      dataIndex: 'studentCode',
      key: 'studentCode',
      render: (code: string | null) => (code ? mono(code) : gachNgang),
    },
    {
      title: L.status,
      dataIndex: 'status',
      key: 'status',
      sorter: (a, b) => a.status.localeCompare(b.status),
      // Su kien 88 nguoi ma chi vai nguoi vang: loc de tim ngay dong can check-in thu cong.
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
}
