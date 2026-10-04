import { useEffect, useState } from 'react';
import { App, Button, Card, Flex, Typography } from 'antd';
import { CameraOutlined, LockOutlined, PlayCircleOutlined, UnorderedListOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { SessionStatusTag } from '@/shared/components/SessionStatusTag';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { EVENT_STATUS } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { CHECKIN_WINDOW, checkinWindow } from '@/shared/utils/events';
import { EVENT_DETAIL_LABEL as L } from '../../constants/labels';
import { useOpenCheckin } from '../../hooks/useEvents';

/** Nut "Mo phien" doi trang thai theo dong ho — tinh lai moi 30 giay la du. */
const NHIP_DONG_HO_MS = 30_000;

function useBayGio() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), NHIP_DONG_HO_MS);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

/**
 * Khoi phien check-in (MH-22). Moi su kien MOT phien (BR-10), mo tay trong khung
 * [bat dau − 30 phut, ket thuc] (BR-11). Ngoai khung: nut khoa KEM ly do bang chu.
 * Su kien da ket thuc ma chua co phien: lap danh sach o trang thai da dong de check-in
 * thu cong. May chu van la noi chan — nut khoa chi de nguoi dung khoi bam vo ich.
 */
export function CheckinActions({ event }: { event: Event }) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const now = useBayGio();
  const mo = useOpenCheckin(event.id);
  const [hoi, setHoi] = useState(false);
  const phien = event.checkinSession;
  const duongCheckin = `/organizer/events/${event.id}/checkin`;
  const duongKetQua = `/organizer/events/${event.id}/results`;

  let noiDung;
  let lyDoKhoa: string | null = null;
  const khung = checkinWindow(event, now);
  const sauKetThuc = khung.state === CHECKIN_WINDOW.ENDED;

  if (phien) {
    noiDung = (
      <Flex gap={SPACE.sm} wrap>
        {phien.status === SESSION_STATUS.OPEN ? (
          <Button type="primary" icon={<CameraOutlined />} onClick={() => navigate(duongCheckin)}>
            {L.goCheckin}
          </Button>
        ) : null}
        <Button
          type={phien.status === SESSION_STATUS.OPEN ? 'default' : 'primary'}
          icon={<UnorderedListOutlined />}
          onClick={() => navigate(duongKetQua)}
        >
          {L.goResults}
        </Button>
      </Flex>
    );
  } else {
    if (event.status === EVENT_STATUS.DRAFT) lyDoKhoa = L.draftLocked;
    else if (khung.state === CHECKIN_WINDOW.TOO_EARLY) lyDoKhoa = L.tooEarly(dayjs(khung.opensAt).format('HH:mm DD/MM/YYYY'));
    noiDung = (
      <Flex vertical gap={SPACE.xs} align="flex-start">
        <Button
          type="primary"
          icon={lyDoKhoa ? <LockOutlined /> : sauKetThuc ? <UnorderedListOutlined /> : <PlayCircleOutlined />}
          disabled={lyDoKhoa !== null}
          onClick={() => setHoi(true)}
        >
          {sauKetThuc ? L.openAfterEnd : L.openSession}
        </Button>
        {lyDoKhoa ? <Typography.Text type="secondary">{lyDoKhoa}</Typography.Text> : null}
      </Flex>
    );
  }

  return (
    <Card
      size="small"
      title={L.sessionStatus}
      extra={phien ? <SessionStatusTag status={phien.status} /> : <Typography.Text type="secondary">{L.noSession}</Typography.Text>}
    >
      {noiDung}
      <ConfirmDialog
        open={hoi}
        title={sauKetThuc ? L.openAfterEnd : L.openTitle}
        content={sauKetThuc ? L.openAfterEndContent : L.openContent}
        okText={sauKetThuc ? L.openAfterEnd : L.openSession}
        confirmLoading={mo.isPending}
        onCancel={() => setHoi(false)}
        onConfirm={() =>
          mo.mutate(undefined, {
            onSuccess: (s) => {
              setHoi(false);
              navigate(s.status === SESSION_STATUS.OPEN ? duongCheckin : duongKetQua);
            },
            onError: (e) => {
              setHoi(false);
              message.error(apiErrorMessage(e));
            },
          })
        }
      />
    </Card>
  );
}
