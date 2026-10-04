/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-23 — Man hinh check-in (dung lai phan lon man nhan dien cua ban truoc). Man hinh CONG KHAI:
 * may quay ve phia dam dong, moi thu o day ai cung doc duoc. Luot thanh cong chi hien
 * ho ten + don vi (BR-16) — khong email, so dien thoai, MSSV.
 *
 * Route theo su kien (`/organizer/events/:eventId/checkin`): moi su kien MOT phien (BR-10),
 * trang lay phien tu su kien roi moi chay vong nhan dien (`CheckinView`). Tren dien thoai
 * `CheckinView` tu doi sang bo cuc doc: camera tren, banner duoi, danh sach ben canh an.
 */
import { Button, Flex, Skeleton, Typography } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { SPACE } from '@/shared/theme/tokens';
import { CheckinView } from '../components/recognition/CheckinView';
import { RECOGNITION_LABEL as L } from '../constants/labels';
import { useEvent } from '../hooks/useEvents';

export function RecognitionPage() {
  const { eventId = '' } = useParams();
  const navigate = useNavigate();
  const suKien = useEvent(eventId);

  if (suKien.isError) {
    return <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void suKien.refetch()} />;
  }
  if (suKien.isPending) return <Skeleton active paragraph={{ rows: 10 }} />;

  const phien = suKien.data.checkinSession;
  if (!phien) {
    return (
      <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
        <EmptyState description={L.noSessionTitle} />
        <Typography.Text type="secondary">{L.noSessionHint}</Typography.Text>
        <Button onClick={() => navigate(`/organizer/events/${eventId}`)}>{L.backToEvent}</Button>
      </Flex>
    );
  }
  // `key` theo phien: doi phien thi dung lai vong nhan dien tu dau.
  return <CheckinView key={phien.id} sessionId={phien.id} eventId={eventId} />;
}
