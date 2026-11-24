/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-05 — Danh sach su kien cong khai (UC-04). Khong can dang nhap. Loc thoi gian (mac dinh "Chua ket thuc"),
 * trong nha / ngoai troi va o tim theo ten; bo loc nam tren duong dan (F5 van giu). Su kien noi bo van hien,
 * co nhan "Noi bo truong" (BR-06). Goi GET /public/events (+ /me/registrations neu da dang nhap).
 */
import { Card, Col, Flex, Form, Grid, Input, Radio, Row, Select, Skeleton } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { EVENT_VENUE_TYPE, EVENT_VENUE_TYPE_LABEL, type EventVenueType } from '@/shared/constants/events';
import { SPACE } from '@/shared/theme/tokens';
import { EventCard } from '../components/EventCard';
import { PUBLIC_LIST_LABEL as L } from '../constants/labels';
import { useMyRegistrations, usePublicEvents } from '../hooks/usePublicEvents';
import { PUBLIC_WHEN, docWhen, locSuKien } from '../utils/eventFilter';

const laLoai = (v: string | null): v is EventVenueType => v === EVENT_VENUE_TYPE.INDOOR || v === EVENT_VENUE_TYPE.OUTDOOR;
const O_LUOI = { xs: 24, sm: 12, lg: 8 } as const;
/** O tim: du cho ten su kien dai vua phai, co lai tren dien thoai. */
const O_TIM_WIDTH = 280;
/** Man hep: moi bo loc mot hang, chiem het be ngang. */
const O_HEP = { flex: '1 1 100%', marginInlineEnd: 0, minWidth: 0 } as const;

interface BoChonProps {
  hep: boolean;
  nhan: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}

/**
 * Nut chon tren may tinh (thay het lua chon trong mot lan nhin); o chon tren dien thoai — 3 nut "Chua ket thuc ·
 * Da ket thuc · Tat ca" rong hon man 390px, tran ngang (ra soat 24/11/2026).
 */
function BoChon({ hep, nhan, value, options, onChange }: BoChonProps) {
  if (hep) {
    return <Select aria-label={nhan} value={value} options={options} onChange={onChange} style={{ width: '100%' }} />;
  }
  return (
    <Radio.Group optionType="button" value={value} options={options} onChange={(e) => onChange(String(e.target.value))} />
  );
}

export function PublicEventsPage() {
  const [params, setParams] = useSearchParams();
  // `=== false`: lan ve dau useBreakpoint tra {} — may tinh khong nhay qua o chon roi ve nut.
  const hep = Grid.useBreakpoint().sm === false;
  const when = docWhen(params.get('when'));
  const tim = params.get('q') ?? '';
  const loaiTho = params.get('venueType');
  const loai = laLoai(loaiTho) ? loaiTho : undefined;
  const q = usePublicEvents({ venueType: loai });
  const cuaToi = useMyRegistrations();
  const daDangKy = new Set((cuaToi.data ?? []).map((r) => r.event.id));

  const doiLoc = (ten: string, giaTri: string | null) => {
    const moi = new URLSearchParams(params);
    if (giaTri) moi.set(ten, giaTri);
    else moi.delete(ten);
    setParams(moi, { replace: true });
  };

  const hienThi = q.data ? locSuKien(q.data, when, tim) : [];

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
    than = <EmptyState description={loai ? L.emptyFiltered : L.empty} />;
  } else if (hienThi.length === 0) {
    than = <EmptyState description={L.emptyFiltered} />;
  } else {
    than = (
      <Row gutter={[SPACE.base, SPACE.base]}>
        {hienThi.map((e) => (
          <Col key={e.id} {...O_LUOI}>
            <EventCard event={e} registered={daDangKy.has(e.id)} />
          </Col>
        ))}
      </Row>
    );
  }

  return (
    <>
      <PageHeader title={L.title} />
      <Form layout="inline" component="div" style={{ marginBottom: SPACE.base, rowGap: SPACE.sm }}>
        <Form.Item style={hep ? O_HEP : { flex: `0 1 ${O_TIM_WIDTH}px`, minWidth: 0 }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={L.searchPlaceholder}
            aria-label={L.searchPlaceholder}
            value={tim}
            onChange={(e) => doiLoc('q', e.target.value || null)}
          />
        </Form.Item>
        <Form.Item label={L.when} style={hep ? O_HEP : undefined}>
          <BoChon
            hep={hep}
            nhan={L.when}
            value={when}
            // Mac dinh khong ghi len duong dan: link chia se van gon.
            onChange={(v) => doiLoc('when', v === PUBLIC_WHEN.NOT_ENDED ? null : v)}
            options={[
              { value: PUBLIC_WHEN.NOT_ENDED, label: L.whenNotEnded },
              { value: PUBLIC_WHEN.ENDED, label: L.whenEnded },
              { value: PUBLIC_WHEN.ALL, label: L.whenAll },
            ]}
          />
        </Form.Item>
        <Form.Item label={L.where} style={hep ? O_HEP : undefined}>
          <BoChon
            hep={hep}
            nhan={L.where}
            value={loai ?? 'all'}
            onChange={(v) => doiLoc('venueType', v === 'all' ? null : v)}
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
