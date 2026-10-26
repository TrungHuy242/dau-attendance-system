/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-08 — Bieu mau dang ky qua link / QR (docs/05 v0.2, UC-26). Mo tu link / ma QR nguoi quan ly phat,
 * KHONG ma email:
 *  - Nguoi cua truong: dang nhap (quay lai dung link) roi bam Dang ky — anh da co trong tai khoan.
 *  - Khach: dien bieu mau la dang ky xong, sau do gui anh khuon mat (luon "Cho xac minh", doi chieu giay to).
 * Goi GET /public/events/:id, POST /public/events/:id/guest-registrations, POST /events/:id/registrations.
 */
import { useState } from 'react';
import { Alert, Button, Card, Divider, Flex, Skeleton, Tag, Typography } from 'antd';
import { EnvironmentOutlined, LockOutlined, LoginOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { apiErrorMessage, apiErrorStatus } from '@/shared/api/axiosClient';
import { ErrorState } from '@/shared/components/ErrorState';
import { EVENT_AUDIENCE, EVENT_AUDIENCE_LABEL, INTERNAL_EMAIL_DOMAIN } from '@/shared/constants/events';
import { REGISTRATION_OUTCOME } from '@/shared/constants/registration';
import { useNow } from '@/shared/hooks/useNow';
import type { Event, GuestRegistrationResult } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, PALETTE, SPACE } from '@/shared/theme/tokens';
import { DoneStep } from '../components/registerByLink/DoneStep';
import { InfoStep } from '../components/registerByLink/InfoStep';
import { PUBLIC_DETAIL_LABEL as LD, REGISTER_LINK_LABEL as L } from '../constants/labels';
import { useMyRegistrations, usePublicEvent, useRegisterEvent } from '../hooks/usePublicEvents';
import { lyDoKhoa } from '../utils/registrationLock';

/** Khung bieu mau hep, uu tien dien thoai (mo tu ma QR). */
const KHUNG_WIDTH = 480;
const TAG_TRUNG_TINH = { color: PALETTE.slate, background: PALETTE.slateBg, borderColor: PALETTE.slateBorder, marginInlineEnd: 0 };

type Xong = { alreadyRegistered: boolean; registeredAt: string; loai: 'khachMoi' | 'taiKhoan' | 'khachCu' };

function TomTatSuKien({ e }: { e: Event }) {
  const bd = dayjs(e.startsAt);
  const kt = dayjs(e.endsAt);
  return (
    <Flex vertical gap={SPACE.xs}>
      {e.audience === EVENT_AUDIENCE.INTERNAL ? (
        <Tag icon={<LockOutlined />} style={{ ...TAG_TRUNG_TINH, alignSelf: 'flex-start' }}>
          {EVENT_AUDIENCE_LABEL.INTERNAL}
        </Tag>
      ) : null}
      <Typography.Title level={4} style={{ margin: 0 }}>
        {e.name}
      </Typography.Title>
      <Typography.Text style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>
        {bd.format('HH:mm DD/MM/YYYY')} – {kt.isSame(bd, 'day') ? kt.format('HH:mm') : kt.format('HH:mm DD/MM/YYYY')}
      </Typography.Text>
      <Typography.Text type="secondary">
        <EnvironmentOutlined /> {e.venueName}
      </Typography.Text>
    </Flex>
  );
}

export function RegisterByLinkPage() {
  const { eventId = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const now = useNow();
  const q = usePublicEvent(eventId);
  const cuaToi = useMyRegistrations();
  const dangKyThang = useRegisterEvent(eventId);
  const [xong, setXong] = useState<Xong | null>(null);

  const khung = (than: React.ReactNode) => (
    <Flex justify="center">
      <Card style={{ width: '100%', maxWidth: KHUNG_WIDTH }}>{than}</Card>
    </Flex>
  );

  if (q.isError) {
    const khongThay = apiErrorStatus(q.error) === 404;
    return khung(
      <ErrorState
        title={khongThay ? LD.notFoundTitle : LD.errorTitle}
        description={khongThay ? LD.notFoundDesc : apiErrorMessage(q.error, LD.errorDescription)}
        onRetry={khongThay ? undefined : () => void q.refetch()}
      />,
    );
  }
  if (q.isPending) return khung(<Skeleton active paragraph={{ rows: 7 }} />);

  const e = q.data;

  const xongKhach = (r: GuestRegistrationResult) => {
    // Vua tao tai khoan khach: may chu cap phien de gui anh ngay. Khach quay lai: khong cap phien.
    if (r.signedIn && r.user && r.accessToken) setSession(r.user, r.accessToken);
    setXong({
      alreadyRegistered: r.outcome === REGISTRATION_OUTCOME.ALREADY_REGISTERED,
      registeredAt: r.registeredAt,
      loai: r.signedIn ? 'khachMoi' : 'khachCu',
    });
  };

  let than: React.ReactNode;
  if (xong) {
    than = <DoneStep {...xong} />;
  } else if (user) {
    // Da dang nhap (nguoi cua truong, hoac khach da co phien): danh tinh tu token, khong bieu mau (CLAUDE.md muc 6).
    const mine = cuaToi.data?.find((r) => r.event.id === e.id);
    const khoa = lyDoKhoa(e, user, now);
    if (mine) {
      than = <DoneStep alreadyRegistered registeredAt={mine.registeredAt} loai="taiKhoan" />;
    } else if (khoa) {
      than = (
        <Alert
          type="warning"
          showIcon
          message={L.closedTitle}
          description={
            <>
              {khoa.text}{' '}
              {khoa.verify ? (
                <Link to="/verify-email" state={{ from: location }}>
                  {LD.verifyNow}
                </Link>
              ) : null}
            </>
          }
        />
      );
    } else {
      than = (
        <Flex vertical gap={SPACE.base}>
          {dangKyThang.isError ? <Alert type="error" showIcon message={apiErrorMessage(dangKyThang.error)} /> : null}
          <Typography.Text>{L.signedInAs(user.fullName)}</Typography.Text>
          <Button
            type="primary"
            size="large"
            block
            loading={dangKyThang.isPending}
            onClick={() =>
              dangKyThang.mutate(undefined, {
                onSuccess: (r) => setXong({ alreadyRegistered: false, registeredAt: r.registeredAt, loai: 'taiKhoan' }),
              })
            }
          >
            {L.registerNow}
          </Button>
        </Flex>
      );
    }
  } else {
    const khoa = lyDoKhoa(e, null, now);
    const noiBo = e.audience === EVENT_AUDIENCE.INTERNAL;
    than = khoa ? (
      <Alert type="warning" showIcon message={L.closedTitle} description={khoa.text} />
    ) : (
      <Flex vertical gap={SPACE.sm}>
        {/* Nguoi cua truong: dang nhap roi quay lai DUNG link nay (RequireAuth / LoginPage doc `from`). */}
        <Typography.Title level={5} style={{ margin: 0 }}>
          {L.schoolTitle}
        </Typography.Title>
        {noiBo ? <Typography.Text type="secondary">{L.internalOnly(INTERNAL_EMAIL_DOMAIN)}</Typography.Text> : null}
        <Button size="large" block icon={<LoginOutlined />} onClick={() => navigate('/login', { state: { from: location } })}>
          {L.schoolLogin}
        </Button>
        {/* BR-06: su kien noi bo chi nhan tai khoan truong -> khong co bieu mau khach. */}
        {noiBo ? null : (
          <>
            <Divider style={{ marginBlock: SPACE.base }} />
            <Typography.Title level={5} style={{ marginTop: 0 }}>
              {L.guestTitle}
            </Typography.Title>
            <InfoStep eventId={e.id} onDone={xongKhach} />
          </>
        )}
      </Flex>
    );
  }

  return khung(
    <>
      <TomTatSuKien e={e} />
      <Divider style={{ marginBlock: SPACE.base }} />
      {than}
    </>,
  );
}
