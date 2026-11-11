/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-30 — Trang chinh nguoi tham gia. Hai khoi, moi khoi tu chiu 4 trang thai: trang thai ho so
 * khuon mat (CHI trang thai, BR-27) dan sang MH-31, va su kien sap toi da dang ky dan sang MH-06.
 * Tren cung: khung nhac su kien trong 24 gio toi (duyet 11/11/2026); danh sach co dem nguoc, "Xem tat ca" sang MH-32.
 * Goi GET /me/face-profile, GET /me/registrations.
 */
import { Alert, Button, Card, Flex, List, Skeleton, Tag, Typography } from 'antd';
import { ClockCircleOutlined, RightOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { useNow } from '@/shared/hooks/useNow';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { UpcomingReminder } from '../components/UpcomingReminder';
import { HOME_LABEL as L } from '../constants/labels';
import { MY_EVENTS_PATH } from '../constants/myEvents';
import { useMyFaceProfile, useMyRegistrations } from '../hooks/useMe';
import { demNguoc, sapToiCuaToi } from '../utils/upcoming';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
/** Du rong cho the ho so ben canh danh sach su kien. */
const CARD_WIDTH = 320;
const LIST_WIDTH = 560;
/** Nhan dem nguoc: tong trung tinh, khong dung dai mau am (danh cho trang thai loi / canh bao). */
const TAG_TRUNG_TINH = { color: PALETTE.slate, background: PALETTE.slateBg, borderColor: PALETTE.slateBorder, marginInlineEnd: 0 };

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

/** Trang chinh chi hien vai dong gan nhat — day du (kem huy, them vao lich) o MH-32 tab "Sap toi". */
const SO_DONG_TRANG_CHINH = 3;

function SapToi() {
  const navigate = useNavigate();
  const now = useNow();
  const q = useMyRegistrations();
  const tatCa = sapToiCuaToi(q.data ?? []);
  const rows = tatCa.slice(0, SO_DONG_TRANG_CHINH);
  return (
    <Card
      title={L.upcomingTitle}
      style={{ flex: `1 1 ${LIST_WIDTH}px`, minWidth: 0 }}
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
                <Button key="xem" size="small" onClick={() => navigate(`/events/${r.event.id}`)}>
                  {L.detail} <RightOutlined />
                </Button>,
              ]}
            >
              <Flex vertical gap={SPACE.xs} style={{ minWidth: 0 }}>
                <Flex gap={SPACE.sm} align="center" wrap>
                  <Tag icon={<ClockCircleOutlined />} style={TAG_TRUNG_TINH}>
                    {demNguoc(r.event, now)}
                  </Tag>
                  <span style={{ overflowWrap: 'anywhere' }}>{r.event.name}</span>
                </Flex>
                <Flex gap={SPACE.sm} align="center" wrap>
                  {mono(dayjs(r.event.startsAt).format('HH:mm DD/MM/YYYY'))}
                  <Typography.Text type="secondary">{r.event.venueName}</Typography.Text>
                </Flex>
              </Flex>
            </List.Item>
          )}
        />
      )}
      {/* Nut o CUOI khung, khong o tieu de: be ngang dien thoai thi tieu de bi cat con "S..." (anh 375px 11/11/2026). */}
      <Flex gap={SPACE.xs} wrap justify="flex-end" style={{ marginTop: SPACE.sm }}>
        {tatCa.length > 0 ? (
          <Button type="link" onClick={() => navigate(MY_EVENTS_PATH)}>
            {L.seeAll} ({tatCa.length}) <RightOutlined />
          </Button>
        ) : null}
        <Button type="link" icon={<SearchOutlined />} onClick={() => navigate('/events?upcoming=true')}>
          {L.findEvents}
        </Button>
      </Flex>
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
      <UpcomingReminder />
      <Flex gap={SPACE.lg} wrap align="flex-start">
        <TheHoSo />
        <SapToi />
      </Flex>
    </>
  );
}
