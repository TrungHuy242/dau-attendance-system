/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-31 — Thong ke & bao cao cua Giang vien (UC-13, Phu luc A.6.3). Chi tinh buoi DA
 * XAC NHAN. BR-09: canh bao nguong, khong ket luan. Ban toi gian: bang thay bieu do.
 */
import { App, Button, Card, Flex, Form, Select, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useSearchParams } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { AbsenceLevelTag } from '@/shared/components/AbsenceLevelTag';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import type { AttendanceReportRow } from '@/shared/schemas';
import { ABSENCE_LEVEL, FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { ReportSummary } from '../components/report/ReportSummary';
import { REPORT_LABEL as L } from '../constants/labels';
import { useMyClassSections } from '../hooks/useMyClassSections';
import { useAttendanceReport, useExportReport } from '../hooks/useReport';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const LOC_WIDTH = 320;

const columns: ColumnsType<AttendanceReportRow> = [
  { title: L.studentCode, dataIndex: 'studentCode', key: 'code', sorter: (a, b) => a.studentCode.localeCompare(b.studentCode), defaultSortOrder: 'ascend', render: (v: string) => mono(v) },
  { title: L.fullName, dataIndex: 'fullName', key: 'name' },
  { title: L.sessions, dataIndex: 'sessionsTotal', key: 'sessions', align: 'right', render: (v: number) => mono(v) },
  { title: L.present, dataIndex: 'presentCount', key: 'present', align: 'right', render: (v: number) => mono(v) },
  { title: L.absent, dataIndex: 'absentCount', key: 'absent', align: 'right', render: (v: number) => mono(v) },
  {
    title: L.absentPeriods,
    key: 'periods',
    align: 'right',
    render: (_, r) => (
      <Flex vertical align="flex-end">
        {mono(r.absentPeriods)}
        {r.excusedPeriods > 0 ? (
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
            {L.excused(r.excusedPeriods)}
          </Typography.Text>
        ) : null}
      </Flex>
    ),
  },
  { title: L.percent, dataIndex: 'absencePercent', key: 'percent', align: 'right', sorter: (a, b) => a.absencePercent - b.absencePercent, render: (v: number) => mono(`${v}%`) },
  {
    title: L.warning,
    key: 'warning',
    filters: [{ text: 'Vượt ngưỡng', value: true }],
    onFilter: (v, r) => r.exceedsThreshold === v,
    // Chi dong VUOT nguong mang nhan — ngoai le moi can noi len.
    render: (_, r) => (r.exceedsThreshold ? <AbsenceLevelTag level={ABSENCE_LEVEL.OVER} /> : null),
  },
  { title: L.byFace, dataIndex: 'byFaceCount', key: 'face', align: 'right', render: (v: number) => mono(v) },
  { title: L.byManual, dataIndex: 'byManualCount', key: 'manual', align: 'right', render: (v: number) => mono(v) },
];

export function ReportPage() {
  const { message } = App.useApp();
  const [params, setParams] = useSearchParams();
  const lop = params.get('classSectionId');
  const cacLop = useMyClassSections();
  const bc = useAttendanceReport(lop);
  const xuat = useExportReport();
  const lopHienTai = cacLop.data?.find((c) => c.id === lop);

  let than;
  if (cacLop.isError) {
    than = <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void cacLop.refetch()} />;
  } else if (!lop) {
    than = (
      <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
        <EmptyState description={L.pickTitle} />
        <Typography.Text type="secondary">{L.pickHint}</Typography.Text>
      </Flex>
    );
  } else if (bc.isError) {
    than = <ErrorState title={L.errorTitle} description={apiErrorMessage(bc.error, L.errorDescription)} onRetry={() => void bc.refetch()} />;
  } else if (!bc.isPending && bc.data.summary.totalStudentSessions === 0 && bc.data.rows.every((r) => r.sessionsTotal === 0)) {
    than = (
      <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
        <EmptyState description={L.empty} />
        <Typography.Text type="secondary">{L.emptyHint}</Typography.Text>
      </Flex>
    );
  } else {
    than = (
      <Flex vertical gap={SPACE.lg}>
        {bc.data ? <ReportSummary s={bc.data.summary} /> : null}
        <Card title={L.rowsTitle} size="small">
          <DataTable<AttendanceReportRow> rowKey="studentId" columns={columns} dataSource={bc.data?.rows} isLoading={bc.isPending} pageSize={20} />
          {bc.data ? (
            <Typography.Paragraph type="secondary" style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}>
              {L.rowsHint(bc.data.summary.totalPeriods, bc.data.summary.absenceThresholdPercent)}
            </Typography.Paragraph>
          ) : null}
        </Card>
      </Flex>
    );
  }

  return (
    <>
      <PageHeader
        title={L.pageTitle}
        description={L.pageDescription}
        extra={
          lop ? (
            <Button
              icon={<DownloadOutlined />}
              loading={xuat.isPending}
              disabled={!bc.data}
              onClick={() =>
                xuat.mutate(
                  { classSectionId: lop, fileName: `chuyen-can-${lopHienTai?.code ?? lop}.csv` },
                  { onError: (e) => message.error(apiErrorMessage(e, L.exportFailed)) },
                )
              }
            >
              {L.export}
            </Button>
          ) : null
        }
      />
      <Form layout="inline" component="div" style={{ marginBottom: SPACE.base }}>
        <Form.Item label={L.classSection}>
          <Select
            value={lop ?? undefined}
            placeholder={L.classSectionPlaceholder}
            loading={cacLop.isPending}
            onChange={(v: string) => setParams({ classSectionId: v })}
            style={{ minWidth: LOC_WIDTH }}
            options={(cacLop.data ?? []).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }))}
          />
        </Form.Item>
      </Form>
      {than}
    </>
  );
}
