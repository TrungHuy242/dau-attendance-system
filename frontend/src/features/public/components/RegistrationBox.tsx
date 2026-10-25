import { useState } from 'react';
import { Alert, App, Button, Card, Flex, Typography } from 'antd';
import { CheckCircleOutlined, FormOutlined, LockOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { useNow } from '@/shared/hooks/useNow';
import type { Event, MyRegistration } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { SPACE } from '@/shared/theme/tokens';
import { PUBLIC_DETAIL_LABEL as L } from '../constants/labels';
import { useCancelRegistration, useRegisterEvent } from '../hooks/usePublicEvents';
import { lyDoKhoa } from '../utils/registrationLock';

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
          <Link to="/participant/face-profile">{L.faceLink}</Link>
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
          // Chua dang nhap: mo bieu mau dang ky qua link (MH-08) — cung duong voi ma QR (docs/05).
          <Button type="primary" icon={<FormOutlined />} onClick={() => navigate(`/dk/${event.id}`)}>
            {L.register}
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
