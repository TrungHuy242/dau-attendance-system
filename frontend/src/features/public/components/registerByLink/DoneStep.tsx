import { Button, Flex, Result, Typography } from 'antd';
import { CameraOutlined, LoginOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { SPACE } from '@/shared/theme/tokens';
import { REGISTER_LINK_LABEL as L } from '../../constants/labels';

interface Props {
  alreadyRegistered: boolean;
  registeredAt: string;
  /** Dang dang nhap sau buoc nay (tai khoan chua co mat khau, hoac vao bang tai khoan san co). */
  signedIn: boolean;
  /** `false` -> moi dat mat khau de dang nhap lai tren may khac (BR-40). */
  hasPassword: boolean;
}

/** Buoc 3 — da dang ky. Moi gui khuon mat ngay de hom do check-in bang camera (khong bat buoc). */
export function DoneStep({ alreadyRegistered, registeredAt, signedIn, hasPassword }: Props) {
  const navigate = useNavigate();
  return (
    <Result
      status="success"
      title={alreadyRegistered ? L.alreadyTitle : L.doneTitle}
      subTitle={L.doneAt(dayjs(registeredAt).format('HH:mm DD/MM/YYYY'))}
      style={{ paddingBlock: SPACE.base, paddingInline: 0 }}
      extra={
        signedIn ? (
          <Flex vertical gap={SPACE.sm}>
            <Button type="primary" size="large" block icon={<CameraOutlined />} onClick={() => navigate('/participant/face-profile')}>
              {L.faceNow}
            </Button>
            {hasPassword ? null : (
              <Button size="large" block onClick={() => navigate('/participant/change-password')}>
                {L.setPassword}
              </Button>
            )}
            <Button type="link" onClick={() => navigate('/participant')}>
              {L.later}
            </Button>
          </Flex>
        ) : (
          <Flex vertical gap={SPACE.sm} align="center">
            <Typography.Text type="secondary">{L.loginToContinue}</Typography.Text>
            <Button type="primary" size="large" icon={<LoginOutlined />} onClick={() => navigate('/login')}>
              {L.login}
            </Button>
          </Flex>
        )
      }
    />
  );
}
