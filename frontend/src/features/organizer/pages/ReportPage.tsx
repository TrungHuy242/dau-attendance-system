/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-25 — Thong ke va xuat danh sach tham gia (UC-18). Chon mot su kien minh quan ly,
 * xem so lieu va danh sach, xuat CSV. Ban toi gian: bang thay bieu do.
 */
import { App, Button, Card, Flex, Form, Select, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { SourceTag } from '@/shared/components/SourceTag';
import { EVENT_STATUS } from '@/shared/constants/events';
import type { EventReportRow } from '@/shared/schemas';
import { FONT, SPACE } from '@/shared/theme/tokens';
import { getEventPermissions } from '@/shared/utils/eventAccess';
import { ReportSummary } from '../components/report/ReportSummary';
import { REPORT_LABEL as L } from '../constants/labels';
import { useMyEvents } from '../hooks/useEvents';
import { useEventReport, useExportContacts, useExportReport, useExportReportWithEmail } from '../hooks/useReport';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const gach = <Typography.Text type="secondary">—</Typography.Text>;
const LOC_WIDTH = 420;

const columns: ColumnsType<EventReportRow> = [
  { title: L.fullName, dataIndex: 'fullName', key: 'name', sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi'), defaultSortOrder: 'ascend' },
  { title: L.organization, dataIndex: 'organization', key: 'org' },
  { title: L.studentCode, dataIndex: 'studentCode', key: 'code', render: (v: string | null) => (v ? mono(v) : gach) },
  { title: L.status, key: 'status', render: (_, r) => <AttendanceStatusTag status={r.status} /> },
  { title: L.source, key: 'source', render: (_, r) => (r.source ? <SourceTag source={r.source} /> : gach) },
  { title: L.recordedAt, dataIndex: 'recordedAt', key: 'at', render: (v: string | null) => (v ? mono(dayjs(v).format('HH:mm DD/MM')) : gach) },
];

export function ReportPage() {
  const { message } = App.useApp();
  const [params, setParams] = useSearchParams();
  const suKienId = params.get('eventId');
  const cacSuKien = useMyEvents();
  const bc = useEventReport(suKienId);
  const xuat = useExportReport();
  const xuatEmail = useExportReportWithEmail();
  const xuatLienHe = useExportContacts();
  // Ban nhap chua co ai dang ky — khong co gi de thong ke.
  const chonDuoc = (cacSuKien.data ?? []).filter((e) => e.status !== EVENT_STATUS.DRAFT);
  const suKienHienTai = (cacSuKien.data ?? []).find((e) => e.id === suKienId);
  const permissions = getEventPermissions(suKienHienTai?.myAccess ?? null);

  let than;
  if (cacSuKien.isError) {
    than = <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void cacSuKien.refetch()} />;
  } else if (!suKienId) {
    than = (
      <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
        <EmptyState description={L.pickTitle} />
      </Flex>
    );
  } else if (bc.isError) {
    than = <ErrorState title={L.errorTitle} description={apiErrorMessage(bc.error, L.errorDescription)} onRetry={() => void bc.refetch()} />;
  } else if (!bc.isPending && bc.data.summary.sessionStatus === null) {
    than = (
      <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
        <EmptyState description={L.empty} />
      </Flex>
    );
  } else {
    than = (
      <Flex vertical gap={SPACE.lg}>
        {bc.data ? <ReportSummary s={bc.data.summary} /> : null}
        <Card title={L.rowsTitle} size="small">
          <DataTable<EventReportRow> rowKey="participantId" columns={columns} dataSource={bc.data?.rows} isLoading={bc.isPending} pageSize={20} />
        </Card>
      </Flex>
    );
  }

  return (
    <>
      <PageHeader
        title={L.pageTitle}
        extra={
          suKienId ? (
            <Flex gap={SPACE.sm} wrap="wrap">
              <Button
                icon={<DownloadOutlined />}
                loading={xuat.isPending}
                disabled={!bc.data || bc.data.summary.sessionStatus === null}
                onClick={() =>
                  xuat.mutate(
                    { eventId: suKienId, fileName: `danh-sach-${bc.data?.summary.eventCode ?? suKienId}.csv` },
                    { onError: (e) => message.error(apiErrorMessage(e, L.exportFailed)) },
                  )
                }
              >
                {L.export}
              </Button>
              {permissions.canExportWithEmail ? (
                <Button
                  icon={<DownloadOutlined />}
                  loading={xuatEmail.isPending}
                  disabled={!bc.data || bc.data.summary.sessionStatus === null}
                  onClick={() =>
                    xuatEmail.mutate(
                      { eventId: suKienId, fileName: `danh-sach-${bc.data?.summary.eventCode ?? suKienId}.csv` },
                      { onError: (e) => message.error(apiErrorMessage(e, L.exportFailed)) },
                    )
                  }
                >
                  {L.exportWithEmail}
                </Button>
              ) : null}
              {permissions.canExportContacts ? (
                <Button
                  icon={<DownloadOutlined />}
                  loading={xuatLienHe.isPending}
                  onClick={() =>
                    xuatLienHe.mutate(
                      { eventId: suKienId, fileName: `lien-he-${suKienHienTai?.code ?? suKienId}.csv` },
                      { onError: (e) => message.error(apiErrorMessage(e, L.exportFailed)) },
                    )
                  }
                >
                  {L.exportContacts}
                </Button>
              ) : null}
            </Flex>
          ) : null
        }
      />
      <Form layout="inline" component="div" style={{ marginBottom: SPACE.base }}>
        <Form.Item label={L.event}>
          <Select
            showSearch
            optionFilterProp="label"
            value={suKienId ?? undefined}
            placeholder={L.eventPlaceholder}
            loading={cacSuKien.isPending}
            onChange={(v: string) => setParams({ eventId: v })}
            style={{ minWidth: LOC_WIDTH }}
            options={chonDuoc.map((e) => ({ value: e.id, label: `${e.code} · ${e.name}` }))}
          />
        </Form.Item>
      </Form>
      {than}
    </>
  );
}
