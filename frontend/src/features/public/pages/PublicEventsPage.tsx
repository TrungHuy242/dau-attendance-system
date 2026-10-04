/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-05 — Danh sach su kien cong khai (UC-04). Khong can dang nhap. Loc "sap dien ra" va
 * trong nha / ngoai troi; bo loc nam tren duong dan (F5 van giu). Su kien noi bo van hien,
 * co nhan "Noi bo truong" (BR-06). Goi GET /public/events (+ /me/registrations neu da dang nhap).
 */
import { Card, Col, Flex, Form, Radio, Row, Skeleton } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { EVENT_VENUE_TYPE, EVENT_VENUE_TYPE_LABEL, type EventVenueType } from '@/shared/constants/events';
import { SPACE } from '@/shared/theme/tokens';
import { EventCard } from '../components/EventCard';
import { PUBLIC_LIST_LABEL as L } from '../constants/labels';
import { useMyRegistrations, usePublicEvents } from '../hooks/usePublicEvents';

const laLoai = (v: string | null): v is EventVenueType => v === EVENT_VENUE_TYPE.INDOOR || v === EVENT_VENUE_TYPE.OUTDOOR;
const O_LUOI = { xs: 24, sm: 12, lg: 8 } as const;

export function PublicEventsPage() {
  const [params, setParams] = useSearchParams();
  const sapToi = params.get('upcoming') === 'true';
  const loaiTho = params.get('venueType');
  const loai = laLoai(loaiTho) ? loaiTho : undefined;
  const q = usePublicEvents({ upcoming: sapToi || undefined, venueType: loai });
  const cuaToi = useMyRegistrations();
  const daDangKy = new Set((cuaToi.data ?? []).map((r) => r.event.id));

  const doiLoc = (ten: string, giaTri: string | null) => {
    const moi = new URLSearchParams(params);
    if (giaTri) moi.set(ten, giaTri);
    else moi.delete(ten);
    setParams(moi, { replace: true });
  };

  let than;
  if (q.isError) {
    than = <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />;
  } else if (q.isPending) {
    than = (
      <Row gutter={[SPACE.base, SPACE.base]}>
        {[0, 1, 2].map((i) => (
          <Col key={i} {...O_LUOI}>
            <Card size="small">
              <Skeleton active paragraph={{ rows: 3 }} />
            </Card>
          </Col>
        ))}
      </Row>
    );
  } else if (q.data.length === 0) {
    than = <EmptyState description={sapToi || loai ? L.emptyFiltered : L.empty} />;
  } else {
    than = (
      <Row gutter={[SPACE.base, SPACE.base]}>
        {q.data.map((e) => (
          <Col key={e.id} {...O_LUOI}>
            <EventCard event={e} registered={daDangKy.has(e.id)} />
          </Col>
        ))}
      </Row>
    );
  }

  return (
    <>
      <PageHeader title={L.title} description={L.description} />
      <Form layout="inline" component="div" style={{ marginBottom: SPACE.base, rowGap: SPACE.sm }}>
        <Form.Item label={L.when}>
          <Radio.Group
            optionType="button"
            value={sapToi ? 'upcoming' : 'all'}
            onChange={(e) => doiLoc('upcoming', e.target.value === 'upcoming' ? 'true' : null)}
            options={[
              { value: 'all', label: L.whenAll },
              { value: 'upcoming', label: L.whenUpcoming },
            ]}
          />
        </Form.Item>
        <Form.Item label={L.where}>
          <Radio.Group
            optionType="button"
            value={loai ?? 'all'}
            onChange={(e) => doiLoc('venueType', e.target.value === 'all' ? null : String(e.target.value))}
            options={[
              { value: 'all', label: L.whereAll },
              { value: EVENT_VENUE_TYPE.INDOOR, label: EVENT_VENUE_TYPE_LABEL.INDOOR },
              { value: EVENT_VENUE_TYPE.OUTDOOR, label: EVENT_VENUE_TYPE_LABEL.OUTDOOR },
            ]}
          />
        </Form.Item>
      </Form>
      <Flex vertical>{than}</Flex>
    </>
  );
}
