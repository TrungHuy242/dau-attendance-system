/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-27 — Timeline ra/vao (UC-22, UC-23). BAN TOI GIAN (chot 25/09/2026): timeline
 * chi xem, sua su kien qua ReasonModal tu bang su kien ben duoi thay vi keo tha.
 * Bat buoc giu: nhan "uoc tinh" + so hieu chinh (BR-29), bo dem an danh (BR-23).
 */
import { Card, Flex, Form, Select, Skeleton, Typography } from 'antd';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { EventsTable } from '../components/presence/EventsTable';
import { PresenceTimeline } from '../components/presence/PresenceTimeline';
import { TrackingSwitch } from '../components/presence/TrackingSwitch';
import { PRESENCE_LABEL as L } from '../constants/labels';
import { useClassSessions } from '../hooks/useClassDetail';
import { useMyClassSections } from '../hooks/useMyClassSections';
import { useSession, useSessionAttendance } from '../hooks/useRecognitionSession';
import { useSessionPresence } from '../hooks/useReviewSession';

const LOC_WIDTH = 280;

/** Noi dung cua MOT buoi da chon — tach ra de cac hook chi chay khi da co sessionId. */
function NoiDungBuoi({ sessionId }: { sessionId: string }) {
  const buoi = useSession(sessionId);
  const raVao = useSessionPresence(sessionId, true);
  const bang = useSessionAttendance(sessionId);

  if (buoi.isError || raVao.isError) {
    return (
      <ErrorState
        title={L.errorTitle}
        description={L.errorDescription}
        onRetry={() => {
          void buoi.refetch();
          void raVao.refetch();
        }}
      />
    );
  }
  if (buoi.isPending || raVao.isPending) return <Skeleton active paragraph={{ rows: 10 }} />;

  // UC-21 — buoi dang mo co cong tac bat/tat giua buoi, ke ca khi chua co su kien nao.
  const congTac = buoi.data.status === SESSION_STATUS.OPEN ? <TrackingSwitch session={buoi.data} /> : null;
  if (raVao.data.events.length === 0 && raVao.data.intervals.length === 0) {
    return (
      <Flex vertical gap={SPACE.lg}>
        {congTac}
        <EmptyState description={L.empty} />
      </Flex>
    );
  }

  const ten = new Map((bang.data ?? []).map((r) => [r.studentId, { code: r.studentCode, name: r.fullName }]));
  return (
    <Flex vertical gap={SPACE.lg}>
      {congTac}
      <Card size="small" title={L.timelineTitle}>
        <Flex vertical gap={SPACE.sm}>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.estimatedNote}
          </Typography.Text>
          {raVao.data.unidentifiedTrackCount > 0 ? (
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
              {L.unidentified(raVao.data.unidentifiedTrackCount)}
            </Typography.Text>
          ) : null}
          <PresenceTimeline
            session={buoi.data}
            intervals={raVao.data.intervals}
            summary={raVao.data.summary}
            names={ten}
          />
        </Flex>
      </Card>
      <Card size="small" title={L.eventsTitle}>
        <EventsTable sessionId={sessionId} events={raVao.data.events} />
      </Card>
    </Flex>
  );
}

export function PresencePage() {
  const [params, setParams] = useSearchParams();
  const lop = params.get('classSectionId') ?? '';
  const buoiId = params.get('sessionId');
  const cacLop = useMyClassSections();
  const cacBuoi = useClassSessions(lop, lop !== '');
  // Buoi co bat theo doi, CONG buoi dang mo (de bat giua buoi — UC-21).
  const coTheoDoi = (cacBuoi.data ?? []).filter(
    (s) => s.presenceTrackingEnabled || s.status === SESSION_STATUS.OPEN,
  );

  return (
    <>
      <PageHeader title={L.pageTitle} description={L.pageDescription} />
      <Form layout="inline" component="div" style={{ marginBottom: SPACE.lg, rowGap: SPACE.sm }}>
        <Form.Item label={L.classSection}>
          <Select
            value={lop || undefined}
            placeholder={L.classPlaceholder}
            loading={cacLop.isPending}
            onChange={(v: string) => setParams({ classSectionId: v })}
            style={{ minWidth: LOC_WIDTH }}
            options={(cacLop.data ?? []).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }))}
          />
        </Form.Item>
        <Form.Item label={L.session}>
          <Select
            value={buoiId ?? undefined}
            placeholder={L.sessionPlaceholder}
            disabled={!lop}
            loading={cacBuoi.isPending && lop !== ''}
            notFoundContent={L.noTrackedSession}
            onChange={(v: string) => setParams({ classSectionId: lop, sessionId: v })}
            style={{ minWidth: LOC_WIDTH }}
            options={coTheoDoi.map((s) => ({
              value: s.id,
              label: `${dayjs(s.openedAt).format('HH:mm DD/MM/YYYY')}${s.status === SESSION_STATUS.OPEN ? ` — ${L.openTag}` : ''}`,
            }))}
          />
        </Form.Item>
      </Form>
      {cacLop.isError ? (
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void cacLop.refetch()} />
      ) : buoiId ? (
        <NoiDungBuoi key={buoiId} sessionId={buoiId} />
      ) : (
        <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
          <EmptyState description={L.pickTitle} />
          <Typography.Text type="secondary">{L.pickHint}</Typography.Text>
        </Flex>
      )}
    </>
  );
}
