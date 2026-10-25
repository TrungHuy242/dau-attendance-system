/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-08 — Bieu mau dang ky qua link / QR (docs/05, UC-26). Mo tu link / ma QR nguoi quan ly phat,
 * KHONG can dang nhap truoc. 3 buoc: dien thong tin -> nhap ma 6 so gui ve email -> xong.
 * Goi GET /public/events/:id, POST /public/events/:id/registration-requests,
 * POST /public/registration-requests/:id/(resend|verify). Dang dang nhap bang tai khoan nguoi tham gia
 * thi bo bieu mau, dang ky thang bang POST /events/:id/registrations nhu MH-06.
 */
import { useState } from 'react';
import { Alert, Button, Card, Divider, Flex, Skeleton, Tag, Typography } from 'antd';
import { EnvironmentOutlined, LockOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link, useLocation, useParams } from 'react-router-dom';
import { apiErrorMessage, apiErrorStatus } from '@/shared/api/axiosClient';
import { ErrorState } from '@/shared/components/ErrorState';
import { EVENT_AUDIENCE, EVENT_AUDIENCE_LABEL } from '@/shared/constants/events';
import { REGISTRATION_OUTCOME } from '@/shared/constants/registration';
import { ROLE } from '@/shared/constants/roles';
import { useNow } from '@/shared/hooks/useNow';
import type { Event, RegistrationForm, RegistrationRequestCreated, RegistrationRequestResult } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, PALETTE, SPACE } from '@/shared/theme/tokens';
import { hasRole } from '@/shared/utils/roles';
import { CodeStep } from '../components/registerByLink/CodeStep';
import { DoneStep } from '../components/registerByLink/DoneStep';
import { InfoStep } from '../components/registerByLink/InfoStep';
import { PUBLIC_DETAIL_LABEL as LD, REGISTER_LINK_LABEL as L } from '../constants/labels';
import { useMyRegistrations, usePublicEvent, useRegisterEvent } from '../hooks/usePublicEvents';
import { lyDoKhoa } from '../utils/registrationLock';

/** Khung bieu mau hep, uu tien dien thoai (mo tu ma QR). */
const KHUNG_WIDTH = 480;
const TAG_TRUNG_TINH = { color: PALETTE.slate, background: PALETTE.slateBg, borderColor: PALETTE.slateBorder, marginInlineEnd: 0 };

type Buoc =
  | { ten: 'info'; values?: RegistrationForm }
  | { ten: 'code'; created: RegistrationRequestCreated; values: RegistrationForm }
  | { ten: 'done'; alreadyRegistered: boolean; registeredAt: string; signedIn: boolean; hasPassword: boolean };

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
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const now = useNow();
  const q = usePublicEvent(eventId);
  const cuaToi = useMyRegistrations();
  const dangKyThang = useRegisterEvent(eventId);
  const [buoc, setBuoc] = useState<Buoc>({ ten: 'info' });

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

  const xongNhapMa = (r: RegistrationRequestResult) => {
    if (r.signedIn && r.user && r.accessToken) setSession(r.user, r.accessToken);
    setBuoc({
      ten: 'done',
      alreadyRegistered: r.outcome === REGISTRATION_OUTCOME.ALREADY_REGISTERED,
      registeredAt: r.registeredAt,
      signedIn: r.signedIn,
      hasPassword: r.user?.hasPassword ?? true,
    });
  };

  let than: React.ReactNode;
  if (buoc.ten === 'done') {
    than = <DoneStep {...buoc} />;
  } else if (user) {
    // Da dang nhap: khong can bieu mau, danh tinh lay tu token (CLAUDE.md muc 6).
    const mine = cuaToi.data?.find((r) => r.event.id === e.id);
    const khoa = lyDoKhoa(e, user, now);
    if (mine) {
      than = <DoneStep alreadyRegistered registeredAt={mine.registeredAt} signedIn={hasRole(user, ROLE.PARTICIPANT)} hasPassword={user.hasPassword} />;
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
                onSuccess: (r) =>
                  setBuoc({ ten: 'done', alreadyRegistered: false, registeredAt: r.registeredAt, signedIn: true, hasPassword: user.hasPassword }),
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
    if (khoa) {
      than = <Alert type="warning" showIcon message={L.closedTitle} description={khoa.text} />;
    } else if (buoc.ten === 'code') {
      than = (
        <CodeStep
          eventId={e.id}
          created={buoc.created}
          onDone={xongNhapMa}
          onEdit={() => setBuoc({ ten: 'info', values: buoc.values })}
        />
      );
    } else {
      than = <InfoStep eventId={e.id} initial={buoc.values} onSent={(created, values) => setBuoc({ ten: 'code', created, values })} />;
    }
  }

  return khung(
    <>
      <TomTatSuKien e={e} />
      <Divider style={{ marginBlock: SPACE.base }} />
      {buoc.ten === 'info' && !user ? (
        <Typography.Title level={5} style={{ marginTop: 0 }}>
          {L.formTitle}
        </Typography.Title>
      ) : null}
      {buoc.ten === 'code' && !user ? (
        <Typography.Title level={5} style={{ marginTop: 0 }}>
          {L.codeTitle}
        </Typography.Title>
      ) : null}
      {than}
    </>,
  );
}
