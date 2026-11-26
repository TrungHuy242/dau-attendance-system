import { Button, Flex, Result } from 'antd';
import { CameraOutlined, LoginOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { AddToCalendarButton } from '@/shared/components/AddToCalendarButton';
import { SPACE } from '@/shared/theme/tokens';
import type { SuKienLich } from '@/shared/utils/calendarFile';
import { PUBLIC_SHELL_LABEL, REGISTER_LINK_LABEL as L } from '../../constants/labels';

interface Props {
  /** Su kien vua dang ky — cho nut "Them vao lich" (file .ics, duyet 11/11/2026). */
  event: SuKienLich;
  alreadyRegistered: boolean;
  registeredAt: string;
  /**
   * - `khachMoi`: vua tao tai khoan khach (dang dang nhap) -> con buoc gui anh khuon mat.
   * - `taiKhoan`: dang nhap bang tai khoan san co -> anh da co trong tai khoan, khong hoi lai.
   * - `khachCu`: email khach da co tu truoc, KHONG duoc cap phien (docs/05 v0.2) -> chi bao da ghi nhan.
   * - `taiKhoanTruong`: email trung tai khoan truong, chua dang nhap (docs/05 v0.3) -> ghi vao tai khoan do,
   *   khong cap phien; moi dang nhap bang MSSV de xem.
   */
  loai: 'khachMoi' | 'taiKhoan' | 'khachCu' | 'taiKhoanTruong';
  /** Loi cam on nguoi tao su kien viet (docs/09 muc 4), vd. "Ket qua tuyen chon se thong bao qua email". */
  thankYou?: string | null;
}

/** Buoc cuoi cua MH-08. */
export function DoneStep({ event, alreadyRegistered, registeredAt, loai, thankYou }: Props) {
  const navigate = useNavigate();
  const gio = `${L.doneAt(dayjs(registeredAt).format('HH:mm DD/MM/YYYY'))}${thankYou && !alreadyRegistered ? ` ${thankYou}` : ''}`;

  if (loai === 'khachMoi') {
    return (
      <Result
        status="success"
        title={L.guestFaceTitle}
        subTitle={`${gio} ${L.guestFaceDesc}`}
        style={{ paddingBlock: SPACE.base, paddingInline: 0 }}
        extra={
          <Flex vertical gap={SPACE.sm}>
            <Button type="primary" size="large" block icon={<CameraOutlined />} onClick={() => navigate('/participant/face-profile')}>
              {L.faceNow}
            </Button>
            <AddToCalendarButton event={event} size="large" />
            <Button type="link" onClick={() => navigate('/participant')}>
              {L.later}
            </Button>
          </Flex>
        }
      />
    );
  }

  return (
    <Result
      status="success"
      title={alreadyRegistered ? L.alreadyTitle : L.doneTitle}
      subTitle={loai === 'taiKhoanTruong' ? `${gio} ${L.schoolDoneDesc}` : gio}
      style={{ paddingBlock: SPACE.base, paddingInline: 0 }}
      extra={
        <Flex gap={SPACE.sm} wrap justify="center">
          <AddToCalendarButton event={event} />
          {loai === 'taiKhoan' ? (
            <Button onClick={() => navigate('/participant')}>{PUBLIC_SHELL_LABEL.myArea}</Button>
          ) : loai === 'taiKhoanTruong' ? (
            <Button icon={<LoginOutlined />} onClick={() => navigate('/login')}>
              {PUBLIC_SHELL_LABEL.login}
            </Button>
          ) : null}
        </Flex>
      }
    />
  );
}
