/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-25 — Dong & xac nhan buoi (UC-11, UC-12; BR-07, BR-08, BR-10). Khep lai luong
 * loi: mo buoi -> nhan dien -> ket thuc -> XAC NHAN. Man hinh RIENG cua GV nen
 * MSSV hien day du (khac S-23).
 *
 * Ba che do theo trang thai buoi, trang tu chon:
 *   OPEN      -> nhac ket thuc phien truoc; bang chi doc.
 *   CLOSED    -> nhap so tiet vang, co phep, diem danh thu cong, xac nhan.
 *   CONFIRMED -> chi doc; sua qua ReasonModal, xem lich su.
 */
import { useState, type ReactNode } from 'react';
import { Alert, App, Button, Flex, Skeleton, Typography } from 'antd';
import { LeftOutlined, PlayCircleOutlined, PoweroffOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate, useParams } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionStatusTag } from '@/shared/components/SessionStatusTag';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import type { AttendanceRecord, Session } from '@/shared/schemas';
import { FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { ClosedReview } from '../components/review/ClosedReview';
import { ConfirmedReview } from '../components/review/ConfirmedReview';
import { baseColumns, mono } from '../components/review/reviewColumns';
import { summarize } from '../components/review/reviewLogic';
import { RECOGNITION_LABEL, REVIEW_LABEL as L } from '../constants/labels';
import { useCloseSession, useSession, useSessionAttendance } from '../hooks/useRecognitionSession';

/** Mot cap nhan/gia tri o dong phu — nhan lui mot bac, gia tri giu mau chu chinh (nhu S-21). */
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
      <span>{session.classSectionName}</span>
      <Flex gap={SPACE.lg} wrap align="center">
        <SessionStatusTag status={session.status} />
        <NhanGiaTri nhan={L.openedAt}>{mono(dayjs(session.openedAt).format('HH:mm DD/MM/YYYY'))}</NhanGiaTri>
        <NhanGiaTri nhan={L.periods}>{mono(session.periods)}</NhanGiaTri>
        <NhanGiaTri nhan={L.present}>{mono(`${s.present}/${s.total}`)}</NhanGiaTri>
        <NhanGiaTri nhan={L.byFace}>{mono(s.byFace)}</NhanGiaTri>
        <NhanGiaTri nhan={L.byManual}>{mono(s.byManual)}</NhanGiaTri>
        <NhanGiaTri nhan={L.absent}>{mono(s.absent)}</NhanGiaTri>
      </Flex>
    </Flex>
  );
}

/** Buoi con MO: chua xac nhan duoc. Hai loi ra — quay lai nhan dien, hoac ket thuc tai day. */
function OpenReview({ session, records }: { session: Session; records: AttendanceRecord[] }) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [hoi, setHoi] = useState(false);
  const dong = useCloseSession(session.id);

  return (
    <Flex vertical gap={SPACE.base}>
      <Alert
        type="info"
        showIcon
        message={L.openTitle}
        description={L.openDesc}
        action={
          <Flex gap={SPACE.sm}>
            <Button icon={<PlayCircleOutlined />} onClick={() => navigate(`/lecturer/session/${session.id}/recognition`)}>
              {L.goRecognition}
            </Button>
            <Button type="primary" icon={<PoweroffOutlined />} onClick={() => setHoi(true)}>
              {L.end}
            </Button>
          </Flex>
        }
      />
      <DataTable<AttendanceRecord> rowKey="id" columns={baseColumns(session)} dataSource={records} pageSize={false} />
      {/* Cung cau chu da chot 24/09/2026 voi nut Ket thuc phien o S-23. */}
      <ConfirmDialog
        open={hoi}
        title={RECOGNITION_LABEL.endTitle}
        content={RECOGNITION_LABEL.endContent}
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

export function ReviewSessionPage() {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const buoi = useSession(sessionId);
  const bang = useSessionAttendance(sessionId);

  const quayLai = (
    <Button
      type="link"
      size="small"
      style={{ paddingInline: 0 }}
      onClick={() => navigate(buoi.data ? `/lecturer/classes/${buoi.data.classSectionId}` : '/lecturer')}
    >
      <LeftOutlined /> {L.backToClass}
    </Button>
  );

  if (buoi.isError || bang.isError) {
    return (
      <>
        {quayLai}
        <ErrorState
          title={L.errorTitle}
          description={apiErrorMessage(buoi.error ?? bang.error, L.errorDescription)}
          onRetry={() => {
            if (buoi.isError) void buoi.refetch();
            if (bang.isError) void bang.refetch();
          }}
        />
      </>
    );
  }

  if (buoi.isPending || bang.isPending) {
    return (
      <>
        {quayLai}
        <Skeleton active title paragraph={{ rows: 1 }} style={{ marginBottom: SPACE.lg }} />
        <DataTable rowKey="id" columns={[]} dataSource={undefined} isLoading skeletonRows={8} />
      </>
    );
  }

  const session = buoi.data;
  const records = bang.data;

  return (
    <>
      {quayLai}
      <PageHeader
        title={L.pageTitle(session.classSectionCode)}
        description={<DongPhu session={session} records={records} />}
      />

      {records.length === 0 ? (
        <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
          <EmptyState description={L.empty} />
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.emptyHint}
          </Typography.Text>
        </Flex>
      ) : session.status === SESSION_STATUS.OPEN ? (
        <OpenReview session={session} records={records} />
      ) : session.status === SESSION_STATUS.CLOSED ? (
        // `key` theo buoi: doi buoi thi dung lai form tu dau, khong mang so lieu buoi cu sang.
        <ClosedReview key={session.id} session={session} records={records} />
      ) : (
        <ConfirmedReview session={session} records={records} />
      )}
    </>
  );
}
