/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-24 — Ket qua check-in va xac nhan (UC-16, UC-17; BR-18, BR-19). Khep lai luong loi:
 * mo phien -> check-in -> ket thuc -> XAC NHAN. Man hinh RIENG cua nguoi quan ly nen hien
 * them MSSV (khac MH-23). Route theo su kien: moi su kien MOT phien (BR-10).
 *
 * Ba che do theo trang thai phien, trang tu chon:
 *   OPEN      -> nhac ket thuc phien truoc; bang chi doc.
 *   CLOSED    -> check-in thu cong nguoi den muon, xac nhan danh sach.
 *   CONFIRMED -> chi doc; sua qua ReasonModal (tru ban ghi cua chinh minh), xem lich su.
 */
import { useState, type ReactNode } from 'react';
import { Alert, App, Button, Flex, Skeleton, Typography } from 'antd';
import { LeftOutlined, PlayCircleOutlined, PoweroffOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate, useParams } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DataTable } from '@/shared/components/DataTable';
import { ReviewTable } from '../components/review/ReviewTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionStatusTag } from '@/shared/components/SessionStatusTag';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import type { AttendanceRecord, Session } from '@/shared/schemas';
import { FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { getEventPermissions, type EventPermissions } from '@/shared/utils/eventAccess';
import { ClosedReview } from '../components/review/ClosedReview';
import { ConfirmedReview } from '../components/review/ConfirmedReview';
import { baseColumns, mono } from '../components/review/reviewColumns';
import { summarize } from '../components/review/reviewLogic';
import { RECOGNITION_LABEL, REVIEW_LABEL as L } from '../constants/labels';
import { useEvent } from '../hooks/useEvents';
import { useCloseSession, useSession, useSessionAttendance } from '../hooks/useRecognitionSession';
import { useVerifications } from '../hooks/useVerifications';

/** Mot cap nhan/gia tri o dong phu — nhan lui mot bac, gia tri giu mau chu chinh (nhu MH-22). */
const NhanGiaTri = ({ nhan, children }: { nhan: string; children: ReactNode }) => (
  <span>
    <span style={{ fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>{nhan}</span>{' '}
    <span style={{ color: PALETTE.textPrimary }}>{children}</span>
  </span>
);

function DongPhu({ session, records }: { session: Session; records: AttendanceRecord[] }) {
  const s = summarize(records);
  return (
    <Flex vertical gap={SPACE.sm}>
      <span>{session.eventName}</span>
      <Flex gap={SPACE.lg} wrap align="center">
        <SessionStatusTag status={session.status} />
        <NhanGiaTri nhan={L.openedAt}>{mono(dayjs(session.openedAt).format('HH:mm DD/MM/YYYY'))}</NhanGiaTri>
        <NhanGiaTri nhan={L.present}>{mono(`${s.present}/${s.total}`)}</NhanGiaTri>
        <NhanGiaTri nhan={L.byFace}>{mono(s.byFace)}</NhanGiaTri>
        <NhanGiaTri nhan={L.byManual}>{mono(s.byManual)}</NhanGiaTri>
        <NhanGiaTri nhan={L.absent}>{mono(s.absent)}</NhanGiaTri>
      </Flex>
    </Flex>
  );
}

/** Phien con MO: chua xac nhan duoc. Hai loi ra — quay lai check-in, hoac ket thuc tai day. */
function OpenReview({
  session,
  records,
  permissions,
}: {
  session: Session;
  records: AttendanceRecord[];
  permissions: EventPermissions;
}) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [hoi, setHoi] = useState(false);
  const dong = useCloseSession(session.id);
  const soChoXacMinh = useVerifications(session.id).data?.length ?? 0;

  return (
    <Flex vertical gap={SPACE.base}>
      <Alert
        type="info"
        showIcon
        message={L.openTitle}
        description={L.openDesc}
        action={
          permissions.canManageCheckin ? (
            <Flex gap={SPACE.sm}>
              <Button icon={<PlayCircleOutlined />} onClick={() => navigate(`/organizer/events/${session.eventId}/checkin`)}>
                {L.goRecognition}
              </Button>
              <Button type="primary" icon={<PoweroffOutlined />} onClick={() => setHoi(true)}>
                {L.end}
              </Button>
            </Flex>
          ) : null
        }
      />
      <ReviewTable columns={baseColumns()} records={records} />
      <ConfirmDialog
        open={hoi}
        title={RECOGNITION_LABEL.endTitle}
        content={
          soChoXacMinh > 0
            ? `${RECOGNITION_LABEL.endPending(soChoXacMinh)} ${RECOGNITION_LABEL.endContent}`
            : RECOGNITION_LABEL.endContent
        }
        okText={RECOGNITION_LABEL.endOk}
        confirmLoading={dong.isPending}
        onCancel={() => setHoi(false)}
        onConfirm={() =>
          dong.mutate(undefined, {
            onSuccess: () => setHoi(false),
            onError: (e) => {
              setHoi(false);
              message.error(apiErrorMessage(e));
            },
          })
        }
      />
    </Flex>
  );
}

function ResultsView({
  sessionId,
  permissions,
}: {
  sessionId: string;
  permissions: EventPermissions;
}) {
  const buoi = useSession(sessionId);
  const bang = useSessionAttendance(sessionId);

  if (buoi.isError || bang.isError) {
    return (
      <ErrorState
        title={L.errorTitle}
        description={apiErrorMessage(buoi.error ?? bang.error, L.errorDescription)}
        onRetry={() => {
          if (buoi.isError) void buoi.refetch();
          if (bang.isError) void bang.refetch();
        }}
      />
    );
  }

  if (buoi.isPending || bang.isPending) {
    return (
      <>
        <Skeleton active title paragraph={{ rows: 1 }} style={{ marginBottom: SPACE.lg }} />
        <DataTable rowKey="id" columns={[]} dataSource={undefined} isLoading skeletonRows={8} />
      </>
    );
  }

  const session = buoi.data;
  const records = bang.data;

  return (
    <>
      <PageHeader title={L.pageTitle(session.eventCode)} description={<DongPhu session={session} records={records} />} />

      {records.length === 0 ? (
        <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
          <EmptyState description={L.empty} />
        </Flex>
      ) : session.status === SESSION_STATUS.OPEN ? (
        <OpenReview session={session} records={records} permissions={permissions} />
      ) : session.status === SESSION_STATUS.CLOSED ? (
        <ClosedReview key={session.id} session={session} records={records} permissions={permissions} />
      ) : (
        <ConfirmedReview session={session} records={records} permissions={permissions} />
      )}
    </>
  );
}

export function ReviewSessionPage() {
  const { eventId = '' } = useParams();
  const navigate = useNavigate();
  const suKien = useEvent(eventId);

  const quayLai = (
    <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => navigate(`/organizer/events/${eventId}`)}>
      <LeftOutlined /> {L.backToEvent}
    </Button>
  );

  if (suKien.isError) {
    return (
      <>
        {quayLai}
        <ErrorState title={L.errorTitle} description={apiErrorMessage(suKien.error, L.errorDescription)} onRetry={() => void suKien.refetch()} />
      </>
    );
  }
  if (suKien.isPending) {
    return (
      <>
        {quayLai}
        <Skeleton active title paragraph={{ rows: 6 }} />
      </>
    );
  }
  const phien = suKien.data.checkinSession;
  const permissions = getEventPermissions(suKien.data.myAccess);
  return (
    <>
      {quayLai}
      {phien ? (
        <ResultsView key={phien.id} sessionId={phien.id} permissions={permissions} />
      ) : (
        <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
          <EmptyState description={L.noSessionTitle} />
          <Typography.Text type="secondary">{L.noSessionHint}</Typography.Text>
        </Flex>
      )}
    </>
  );
}
