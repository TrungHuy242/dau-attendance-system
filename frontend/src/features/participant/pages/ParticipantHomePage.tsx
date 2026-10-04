/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * Trang chinh nguoi tham gia. Hai khoi, moi khoi tu chiu 4 trang thai: trang thai ho so
 * khuon mat (CHI trang thai, BR-27) va 5 su kien gan nhat dan sang chi tiet ket qua.
 * Danh sach su kien da dang ky (MH-30) va gui khuon mat (MH-31) lam o dot sau.
 */
import { Button, Card, Flex, List, Skeleton, Typography } from 'antd';
import { RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { HOME_LABEL as L } from '../constants/labels';
import { useMyAttendance, useMyFaceProfile } from '../hooks/useMe';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
/** Du rong cho the ho so ben canh danh sach su kien. */
const CARD_WIDTH = 320;
const LIST_WIDTH = 560;
const SO_GAN_DAY = 5;

function TheHoSo() {
  const q = useMyFaceProfile();
  const status = q.data?.status ?? FACE_PROFILE_STATUS.NOT_ENROLLED;
  return (
    <Card title={L.faceTitle} style={{ flex: `0 1 ${CARD_WIDTH}px`, minWidth: 0 }}>
      {q.isError ? (
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <Skeleton active paragraph={{ rows: 2 }} />
      ) : (
        <Flex vertical gap={SPACE.sm} align="flex-start">
          {/* 404 = chua co ho so -> coi nhu Chua co ho so, khong phai loi. */}
          <FaceProfileStatusTag status={status} />
          {q.data?.updatedAt ? (
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
              {L.faceUpdatedAt} {mono(dayjs(q.data.updatedAt).format('DD/MM/YYYY'))}
            </Typography.Text>
          ) : null}
          {status === FACE_PROFILE_STATUS.PENDING_REVIEW ? (
            <Typography.Text style={{ fontSize: FONT_SIZE.sm }}>{L.facePendingReview}</Typography.Text>
          ) : status !== FACE_PROFILE_STATUS.ACTIVE ? (
            <Typography.Text style={{ fontSize: FONT_SIZE.sm }}>{L.faceNotActive}</Typography.Text>
          ) : null}
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
            {L.faceHint}
          </Typography.Text>
        </Flex>
      )}
    </Card>
  );
}

function GanDay() {
  const navigate = useNavigate();
  const q = useMyAttendance();
  return (
    <Card
      title={L.recentTitle}
      style={{ flex: `1 1 ${LIST_WIDTH}px`, minWidth: 0 }}
      extra={
        <Button type="link" onClick={() => navigate('/participant/history')}>
          {L.viewAll} <RightOutlined />
        </Button>
      }
    >
      {q.isError ? (
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : q.data.length === 0 ? (
        <EmptyState description={L.recentEmpty} />
      ) : (
        <List
          dataSource={q.data.slice(0, SO_GAN_DAY)}
          renderItem={(r) => (
            <List.Item
              key={r.session.id}
              actions={[
                <Button key="xem" type="link" size="small" aria-label={r.session.eventName} onClick={() => navigate(`/participant/sessions/${r.session.id}`)}>
                  <RightOutlined />
                </Button>,
              ]}
            >
              <Flex gap={SPACE.lg} align="center" wrap style={{ minWidth: 0 }}>
                {mono(dayjs(r.session.openedAt).format('DD/MM HH:mm'))}
                <span>{r.session.eventName}</span>
                <AttendanceStatusTag status={r.record.status} />
              </Flex>
            </List.Item>
          )}
        />
      )}
    </Card>
  );
}

export function ParticipantHomePage() {
  const ten = useAuthStore((s) => s.user?.fullName ?? '');
  return (
    <>
      <PageHeader title={L.greeting(ten)} description={L.description} />
      <Flex gap={SPACE.lg} wrap align="flex-start">
        <TheHoSo />
        <GanDay />
      </Flex>
    </>
  );
}
