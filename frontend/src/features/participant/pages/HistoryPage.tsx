/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-32 — Lich su tham gia (chi cua minh, danh tinh tu token). Mot dong = mot su kien
 * da dong phien; phien dang mo khong hien vi ket qua con dang chay. Bam dong de MO RONG xem
 * chi tiet (gop man chi tiet rieng cu vao day) — chi tiet goi GET /me/sessions/:id voi id tu danh sach.
 */
import { Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { DataTable } from '@/shared/components/DataTable';
import { PageHeader } from '@/shared/components/PageHeader';
import { SourceTag } from '@/shared/components/SourceTag';
import { ATTENDANCE_STATUS_LABEL, type AttendanceStatus } from '@/shared/constants/attendance';
import type { MyAttendanceRow } from '@/shared/schemas';
import { FONT } from '@/shared/theme/tokens';
import { SessionResultDetail } from '../components/SessionResultDetail';
import { HISTORY_LABEL as L } from '../constants/labels';
import { useMyAttendance } from '../hooks/useMe';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;

export function HistoryPage() {
  const q = useMyAttendance();

  const columns: ColumnsType<MyAttendanceRow> = [
    {
      title: L.date,
      key: 'date',
      render: (_, r) => mono(dayjs(r.session.openedAt).format('DD/MM/YYYY HH:mm')),
    },
    {
      title: L.event,
      key: 'event',
      render: (_, r) => (
        <span>
          {mono(r.session.eventCode)} · {r.session.eventName}
        </span>
      ),
    },
    {
      title: L.status,
      key: 'status',
      filters: (Object.keys(ATTENDANCE_STATUS_LABEL) as AttendanceStatus[]).map((k) => ({ text: ATTENDANCE_STATUS_LABEL[k], value: k })),
      onFilter: (v, r) => r.record.status === v,
      render: (_, r) => <AttendanceStatusTag status={r.record.status} />,
    },
    {
      title: L.source,
      key: 'source',
      render: (_, r) => (r.record.source ? <SourceTag source={r.record.source} /> : <Typography.Text type="secondary">{L.notRecorded}</Typography.Text>),
    },
  ];

  return (
    <>
      <PageHeader title={L.pageTitle} description={`${L.pageDescription}. ${L.expandHint}`} />
      <DataTable<MyAttendanceRow>
        rowKey={(r) => r.record.id}
        columns={columns}
        dataSource={q.data}
        isLoading={q.isPending}
        isError={q.isError}
        onRetry={() => void q.refetch()}
        emptyDescription={L.empty}
        pageSize={20}
        expandable={{
          expandRowByClick: true,
          // Chi render (va chi goi chi tiet) khi dong duoc mo.
          expandedRowRender: (r) => <SessionResultDetail sessionId={r.session.id} />,
        }}
      />
    </>
  );
}
