import { Button, Typography } from 'antd';
import { HistoryOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { SourceTag } from '@/shared/components/SourceTag';
import { ATTENDANCE_STATUS } from '@/shared/constants/attendance';
import type { EventReportRow } from '@/shared/schemas';
import { FONT } from '@/shared/theme/tokens';
import { dinhDangThoiLuong } from '@/shared/utils/thoiLuong';
import { REPORT_LABEL as L } from '../../constants/labels';
import { NhanRaVao } from './NhanRaVao';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const gach = <Typography.Text type="secondary">—</Typography.Text>;

/** Cot ra / vao — an khi phien chi check-in (BR-79): khong ai co gio ra, thoi gian co mat chi la uoc tinh. */
const COT_RA_VAO = new Set(['out', 'presence', 'notes']);

/** Cot bang MH-25 (tach khoi ReportPage de trang khong vuot 250 dong — CLAUDE.md muc 4). */
export function reportColumns(onViewMovements: (r: EventReportRow) => void, coRa = true): ColumnsType<EventReportRow> {
  const cot: ColumnsType<EventReportRow> = [
    { title: L.fullName, dataIndex: 'fullName', key: 'name', sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi'), defaultSortOrder: 'ascend' },
    { title: L.organization, dataIndex: 'organization', key: 'org' },
    { title: L.studentCode, dataIndex: 'studentCode', key: 'code', render: (v: string | null) => (v ? mono(v) : gach) },
    { title: L.status, key: 'status', render: (_, r) => <AttendanceStatusTag status={r.status} /> },
    { title: L.source, key: 'source', render: (_, r) => (r.source ? <SourceTag source={r.source} /> : gach) },
    { title: L.recordedAt, dataIndex: 'recordedAt', key: 'at', render: (v: string | null) => (v ? mono(dayjs(v).format('HH:mm DD/MM')) : gach) },
    { title: L.colLastOut, dataIndex: 'lastOutAt', key: 'out', render: (v: string | null | undefined) => (v ? mono(dayjs(v).format('HH:mm')) : gach) },
    {
      title: L.colPresence,
      key: 'presence',
      sorter: (a, b) => (a.presenceSeconds ?? 0) - (b.presenceSeconds ?? 0),
      render: (_, r) =>
        // Thieu truong (du lieu cu) -> "—", KHONG ghi "0 phut" cho nguoi co mat that.
        r.status === ATTENDANCE_STATUS.PRESENT && r.presenceSeconds !== undefined ? (
          <>
            {mono(dinhDangThoiLuong(r.presenceSeconds))}
            {r.presenceEstimated ? <Typography.Text type="secondary"> ({L.estimated})</Typography.Text> : null}
          </>
        ) : (
          gach
        ),
    },
    { title: L.colNotes, key: 'notes', render: (_, r) => <NhanRaVao r={r} /> },
    {
      title: '',
      key: 'view',
      render: (_, r) =>
        r.recordId && r.source ? (
          <Button size="small" type="link" icon={<HistoryOutlined />} onClick={() => onViewMovements(r)}>
            {L.viewMovements}
          </Button>
        ) : null,
    },
  ];
  return coRa ? cot : cot.filter((c) => !COT_RA_VAO.has(String(c.key)));
}
