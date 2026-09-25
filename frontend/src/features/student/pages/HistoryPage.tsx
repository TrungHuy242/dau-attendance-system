/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-41 — Lich su diem danh cua Sinh vien (UC-16, RBAC 4.3: chi cua minh).
 * Loc theo lop o MAY CHU, lop dang chon nam tren duong dan (F5 van giu).
 * So tiet vang chi hien khi buoi DA XAC NHAN (BR-08) — truoc do la con so chua co.
 */
import { Button, Flex, Form, Select, Typography } from 'antd';
import { RightOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { DataTable } from '@/shared/components/DataTable';
import { PageHeader } from '@/shared/components/PageHeader';
import { SourceTag } from '@/shared/components/SourceTag';
import { ATTENDANCE_STATUS_LABEL, SESSION_STATUS, type AttendanceStatus } from '@/shared/constants/attendance';
import type { MyAttendanceRow } from '@/shared/schemas';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { HISTORY_LABEL as L } from '../constants/labels';
import { useMyAttendance, useMyClassSections } from '../hooks/useMe';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
/** Du rong cho ten lop dai nhat tren mot dong. */
const LOC_WIDTH = 320;

export function HistoryPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const lopDangChon = params.get('classSectionId') ?? undefined;
  const cacLop = useMyClassSections();
  const q = useMyAttendance(lopDangChon);

  const columns: ColumnsType<MyAttendanceRow> = [
    {
      title: L.date,
      key: 'date',
      render: (_, r) => mono(dayjs(r.session.openedAt).format('DD/MM/YYYY HH:mm')),
    },
    {
      title: L.classSection,
      key: 'class',
      render: (_, r) => (
        <span>
          {mono(r.session.classSectionCode)} · {r.session.classSectionName}
        </span>
      ),
    },
    { title: L.periods, key: 'periods', align: 'right', render: (_, r) => mono(r.session.periods) },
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
    {
      title: L.absentPeriods,
      key: 'absent',
      align: 'right',
      render: (_, r) =>
        r.session.status === SESSION_STATUS.CONFIRMED ? (
          <span>
            {mono(r.record.absentPeriods)}
            {r.record.excused && r.record.absentPeriods > 0 ? <Typography.Text type="secondary"> ({L.excused})</Typography.Text> : null}
          </span>
        ) : (
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.pending}
          </Typography.Text>
        ),
    },
    {
      title: '',
      key: 'view',
      render: (_, r) => (
        <Button type="link" size="small" onClick={() => navigate(`/student/sessions/${r.session.id}`)}>
          {L.view} <RightOutlined />
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title={L.pageTitle} description={L.pageDescription} />
      <Form layout="inline" component="div" style={{ marginBottom: SPACE.base }}>
        <Form.Item label={L.classFilter}>
          <Select
            value={lopDangChon ?? ''}
            onChange={(v: string) => setParams(v ? { classSectionId: v } : {})}
            loading={cacLop.isPending}
            style={{ minWidth: LOC_WIDTH }}
            options={[
              { value: '', label: L.allClasses },
              ...(cacLop.data ?? []).map((c) => ({ value: c.classSectionId, label: `${c.code} · ${c.name}` })),
            ]}
          />
        </Form.Item>
      </Form>
      <Flex vertical gap={SPACE.sm}>
        <DataTable<MyAttendanceRow>
          rowKey={(r) => r.record.id}
          columns={columns}
          dataSource={q.data}
          isLoading={q.isPending}
          isError={q.isError}
          onRetry={() => void q.refetch()}
          emptyDescription={lopDangChon ? L.emptyFiltered : L.empty}
          pageSize={20}
        />
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
          {L.pendingHint}
        </Typography.Text>
      </Flex>
    </>
  );
}
