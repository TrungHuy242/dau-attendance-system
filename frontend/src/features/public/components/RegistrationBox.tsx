import { useState } from 'react';
import { Alert, App, Button, Card, Flex, Typography } from 'antd';
import { CheckCircleOutlined, LockOutlined, LoginOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EVENT_AUDIENCE, INTERNAL_EMAIL_DOMAIN, REGISTRATION_STATE } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import { useNow } from '@/shared/hooks/useNow';
import type { Event, MyRegistration, User } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { SPACE } from '@/shared/theme/tokens';
import { isInternalEmail, registrationState } from '@/shared/utils/events';
import { hasRole } from '@/shared/utils/roles';
import { PUBLIC_DETAIL_LABEL as L } from '../constants/labels';
import { useCancelRegistration, useRegisterEvent } from '../hooks/usePublicEvents';

/**
 * Ly do KHONG dang ky duoc, bang chu — hoac null neu dang ky duoc. Chi la giao dien: may chu
 * chan lai dung nhung dieu nay (BR-06, BR-07). Nguoi chua dang nhap khong bi chan o day: bam
 * Dang ky se sang dang nhap.
 */
function lyDoKhoa(event: Event, user: User | null, now: number): { text: string; verify?: boolean } | null {
  const tt = registrationState(event, now);
  if (tt === null) return { text: L.lockedEnded };
  if (tt === REGISTRATION_STATE.DEADLINE_PASSED) return { text: L.lockedDeadline };
  if (user && !hasRole(user, ROLE.PARTICIPANT)) return { text: L.lockedAdmin };
  if (user && event.audience === EVENT_AUDIENCE.INTERNAL) {
    if (!isInternalEmail(user.email, INTERNAL_EMAIL_DOMAIN)) return { text: L.lockedDomain(INTERNAL_EMAIL_DOMAIN) };
    if (!user.emailVerified) return { text: L.lockedUnverified, verify: true };
  }
  if (tt === REGISTRATION_STATE.FULL) return { text: L.lockedFull };
  return null;
}

/** MH-06 — khoi Dang ky / Huy dang ky. Danh tinh lay tu token, body rong (CLAUDE.md muc 6). */
export function RegistrationBox({ event, mine }: { event: Event; mine: MyRegistration | undefined }) {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const now = useNow();
  const dangKy = useRegisterEvent(event.id);
  const huy = useCancelRegistration(event.id);
  const [hoiHuy, setHoiHuy] = useState(false);

  if (mine) {
    const conHuyDuoc = now <= Date.parse(event.registrationDeadline);
    return (
      <Card size="small" title={L.boxTitle}>
        <Flex vertical gap={SPACE.sm} align="flex-start">
          <Typography.Text>
            <CheckCircleOutlined /> {L.registeredAt(dayjs(mine.registeredAt).format('HH:mm DD/MM/YYYY'))}
          </Typography.Text>
          <Typography.Text type="secondary">
            {L.faceHint} <Link to="/participant/face-profile">{L.faceLink}</Link>
          </Typography.Text>
          {conHuyDuoc ? (
            <Button danger onClick={() => setHoiHuy(true)}>
              {L.cancel}
            </Button>
          ) : (
            <Typography.Text type="secondary">
              <LockOutlined /> {L.cancelLocked}
            </Typography.Text>
          )}
        </Flex>
        <ConfirmDialog
          open={hoiHuy}
          title={L.cancelTitle}
          content={L.cancelContent}
          okText={L.cancel}
          danger
          confirmLoading={huy.isPending}
          onCancel={() => setHoiHuy(false)}
          onConfirm={() =>
            huy.mutate(undefined, {
              onSuccess: () => {
                setHoiHuy(false);
                message.success(L.cancelled);
              },
              onError: (e) => {
                setHoiHuy(false);
                message.error(apiErrorMessage(e));
              },
            })
          }
        />
      </Card>
    );
  }

  const khoa = lyDoKhoa(event, user, now);
  return (
    <Card size="small" title={L.boxTitle}>
      <Flex vertical gap={SPACE.sm} align="flex-start">
        {dangKy.isError ? <Alert type="error" showIcon message={apiErrorMessage(dangKy.error)} /> : null}
        {!user && !khoa ? (
          <Button type="primary" icon={<LoginOutlined />} onClick={() => navigate('/login', { state: { from: location } })}>
            {L.registerLogin}
          </Button>
        ) : (
          <Button
            type="primary"
            icon={khoa ? <LockOutlined /> : undefined}
            disabled={khoa !== null}
            loading={dangKy.isPending}
            onClick={() => dangKy.mutate(undefined, { onSuccess: () => message.success(L.registered) })}
          >
            {L.register}
          </Button>
        )}
        {khoa ? (
          <Typography.Text type="secondary">
            {khoa.text}{' '}
            {khoa.verify ? (
              <Link to="/verify-email" state={{ from: location }}>
                {L.verifyNow}
              </Link>
            ) : null}
          </Typography.Text>
        ) : null}
      </Flex>
    </Card>
  );
}
