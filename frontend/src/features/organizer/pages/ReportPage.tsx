/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-25 — Thong ke va xuat danh sach tham gia (UC-18). Chon mot su kien minh quan ly,
 * xem so lieu va danh sach, xuat CSV. Ban toi gian: bang thay bieu do.
 */
import { useState } from 'react';
import { App, Button, Card, Flex, Form, Select } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { EVENT_STATUS } from '@/shared/constants/events';
import type { Event, EventReportRow } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { getEventPermissions } from '@/shared/utils/eventAccess';
import { FlowCharts } from '../components/report/FlowCharts';
import { MovementTimeline } from '../components/report/MovementTimeline';
import { PresenceSummary } from '../components/report/PresenceSummary';
import { ReportSummary } from '../components/report/ReportSummary';
import { reportColumns } from '../components/report/reportColumns';
import { REPORT_LABEL as L } from '../constants/labels';
import { useMyEvents } from '../hooks/useEvents';
import {
  useEventReport,
  useExportContacts,
  useExportMovements,
  useExportReport,
  useExportReportWithEmail,
} from '../hooks/useReport';

const LOC_WIDTH = 420;

/** Su kien dang dien ra; khong co thi su kien da bat dau gan nhat; khong co nua thi su kien sap toi gan nhat. */
function suKienMacDinh(ds: readonly Event[]): Event | undefined {
  const dangDienRa = ds.find((e) => e.status === EVENT_STATUS.ONGOING);
  if (dangDienRa) return dangDienRa;
  const now = Date.now();
  const daBatDau = ds.filter((e) => dayjs(e.startsAt).valueOf() <= now).sort((a, b) => dayjs(b.startsAt).diff(a.startsAt));
  if (daBatDau[0]) return daBatDau[0];
  return [...ds].sort((a, b) => dayjs(a.startsAt).diff(b.startsAt))[0];
}

export function ReportPage() {
  const { message } = App.useApp();
  const [params, setParams] = useSearchParams();
  const cacSuKien = useMyEvents();
  // Ban nhap chua co ai dang ky — khong co gi de thong ke.
  const chonDuoc = (cacSuKien.data ?? []).filter((e) => e.status !== EVENT_STATUS.DRAFT);
  // Mo trang ma chua chon: CHON SAN su kien dang dien ra, khong thi su kien gan nhat da bat dau (ra soat 24/11/2026 —
  // truoc day trang trong tron, phai tu chon). Chi suy ra o day, khong ghi vao URL, nen nut Back van nhu cu.
  const suKienId = params.get('eventId') ?? suKienMacDinh(chonDuoc)?.id ?? null;
  const bc = useEventReport(suKienId);
  const xuat = useExportReport();
  const xuatEmail = useExportReportWithEmail();
  const xuatLienHe = useExportContacts();
  const xuatLuot = useExportMovements();
  // Nguoi dang xem dong thoi gian ra / vao (docs/09 muc 5); null = ngan keo dong.
  const [xemLuot, setXemLuot] = useState<EventReportRow | null>(null);
  // BR-79: phien chi check-in -> khong co gio ra, an the va cot ra / vao (thieu truong = may chu cu = coi nhu co).
  const coRa = bc.data?.summary.checkoutEnabled !== false;
  const columns = reportColumns(setXemLuot, coRa);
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
        {bc.data && coRa ? <PresenceSummary s={bc.data.summary} /> : null}
        <FlowCharts eventId={suKienId} />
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
              <Button
                icon={<DownloadOutlined />}
                loading={xuatLuot.isPending}
                disabled={!bc.data || bc.data.summary.sessionStatus === null}
                onClick={() =>
                  xuatLuot.mutate(
                    { eventId: suKienId, fileName: `luot-ra-vao-${bc.data?.summary.eventCode ?? suKienId}.csv` },
                    { onError: (e) => message.error(apiErrorMessage(e, L.exportFailed)) },
                  )
                }
              >
                {L.exportMovements}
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
        {/* O chon co theo man hinh: truoc day minWidth 420 lam tran ngang tren dien thoai (ra soat 24/11/2026). */}
        <Form.Item label={L.event} style={{ flex: `0 1 ${LOC_WIDTH}px`, minWidth: 0, marginInlineEnd: 0 }}>
          <Select
            showSearch
            optionFilterProp="label"
            value={suKienId ?? undefined}
            placeholder={L.eventPlaceholder}
            loading={cacSuKien.isPending}
            onChange={(v: string) => setParams({ eventId: v })}
            style={{ width: '100%' }}
            options={chonDuoc.map((e) => ({ value: e.id, label: `${e.code} · ${e.name}` }))}
          />
        </Form.Item>
      </Form>
      {than}
      <MovementTimeline
        recordId={xemLuot?.recordId ?? null}
        fullName={xemLuot?.fullName ?? ''}
        onClose={() => setXemLuot(null)}
        canEdit={permissions.canEditAttendance && bc.data?.summary.sessionStatus === SESSION_STATUS.CONFIRMED}
      />
    </>
  );
}
