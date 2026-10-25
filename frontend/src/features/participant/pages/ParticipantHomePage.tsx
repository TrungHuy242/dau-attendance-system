/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-30 — Trang chinh nguoi tham gia. Hai khoi, moi khoi tu chiu 4 trang thai: trang thai ho so
 * khuon mat (CHI trang thai, BR-27) dan sang MH-31, va su kien sap toi da dang ky dan sang MH-06.
 * Goi GET /me/face-profile, GET /me/registrations.
 */
import { Alert, Button, Card, Flex, List, Skeleton, Typography } from 'antd';
import { RightOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { EventStatusTag } from '@/shared/components/EventStatusTag';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { EVENT_STATUS } from '@/shared/constants/events';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { HOME_LABEL as L } from '../constants/labels';
import { useMyFaceProfile, useMyRegistrations } from '../hooks/useMe';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
/** Du rong cho the ho so ben canh danh sach su kien. */
const CARD_WIDTH = 320;
const LIST_WIDTH = 560;

function TheHoSo() {
  const navigate = useNavigate();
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
          <FaceProfileStatusTag status={status} />
          {q.data?.updatedAt ? (
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
              {L.faceUpdatedAt} {mono(dayjs(q.data.updatedAt).format('DD/MM/YYYY'))}
            </Typography.Text>
          ) : null}
          {status === FACE_PROFILE_STATUS.PENDING_VERIFICATION ? (
            <Typography.Text style={{ fontSize: FONT_SIZE.sm }}>{L.facePendingReview}</Typography.Text>
          ) : status !== FACE_PROFILE_STATUS.ACTIVE ? (
            <Typography.Text style={{ fontSize: FONT_SIZE.sm }}>{L.faceNotActive}</Typography.Text>
          ) : null}
          <Button onClick={() => navigate('/participant/face-profile')}>
            {L.faceOpen} <RightOutlined />
          </Button>
        </Flex>
      )}
    </Card>
  );
}

function SapToi() {
  const navigate = useNavigate();
  const q = useMyRegistrations();
  // Chi su kien chua ket thuc, gan nhat truoc.
  const rows = (q.data ?? [])
    .filter((r) => r.event.status === EVENT_STATUS.PUBLISHED || r.event.status === EVENT_STATUS.ONGOING)
    .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
  return (
    <Card
      title={L.upcomingTitle}
      style={{ flex: `1 1 ${LIST_WIDTH}px`, minWidth: 0 }}
      extra={
        <Button type="link" icon={<SearchOutlined />} onClick={() => navigate('/events?upcoming=true')}>
          {L.findEvents}
        </Button>
      }
    >
      {q.isError ? (
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : rows.length === 0 ? (
        <EmptyState description={L.upcomingEmpty} />
      ) : (
        <List
          dataSource={rows}
          renderItem={(r) => (
            <List.Item
              key={r.registrationId}
              actions={[
                <Button key="xem" type="link" size="small" aria-label={r.event.name} onClick={() => navigate(`/events/${r.event.id}`)}>
                  <RightOutlined />
                </Button>,
              ]}
            >
              <Flex vertical gap={SPACE.xs} style={{ minWidth: 0 }}>
                <span>{r.event.name}</span>
                <Flex gap={SPACE.sm} align="center" wrap>
                  {mono(dayjs(r.event.startsAt).format('HH:mm DD/MM/YYYY'))}
                  <Typography.Text type="secondary">{r.event.venueName}</Typography.Text>
                  {r.event.status === EVENT_STATUS.ONGOING ? <EventStatusTag status={r.event.status} /> : null}
                </Flex>
              </Flex>
            </List.Item>
          )}
        />
      )}
    </Card>
  );
}

export function ParticipantHomePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  return (
    <>
      <PageHeader title={L.greeting(user?.fullName ?? '')} />
      {/* BR-40 — tai khoan tao qua link / QR chua co mat khau: nhac dat de dang nhap lai tren may khac. */}
      {user && !user.hasPassword ? (
        <Alert
          type="info"
          showIcon
          message={L.noPassword}
          action={
            <Button size="small" onClick={() => navigate('/participant/change-password')}>
              {L.setPassword}
            </Button>
          }
          style={{ marginBottom: SPACE.base }}
        />
      ) : null}
      <Flex gap={SPACE.lg} wrap align="flex-start">
        <TheHoSo />
        <SapToi />
      </Flex>
    </>
  );
}
