/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-32 — Su kien da dang ky (doi ten tu "Lich su tham gia" 11/11/2026, phan hoi test tay chuc nang 5:
 * khong tim ra cho xem / huy su kien da dang ky). Hai tab, tab dang chon nam tren duong dan (?tab=):
 *   - "Sap toi": su kien chua ket thuc — dem nguoc, han huy, Xem chi tiet / Them vao lich / Huy dang ky.
 *   - "Da ket thuc": bang ket qua tham gia nhu cu, bam dong de mo rong.
 * Moi tab tu chiu 4 trang thai. Goi GET /me/registrations, GET /me/attendance, GET /me/sessions/:id.
 */
import { Tabs } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/shared/components/PageHeader';
import { PastAttendanceTable } from '../components/PastAttendanceTable';
import { UpcomingList } from '../components/UpcomingList';
import { MY_EVENTS_LABEL as L } from '../constants/labels';
import { MY_EVENTS_TAB } from '../constants/myEvents';

export function HistoryPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === MY_EVENTS_TAB.PAST ? MY_EVENTS_TAB.PAST : MY_EVENTS_TAB.UPCOMING;

  return (
    <>
      <PageHeader title={L.pageTitle} />
      <Tabs
        activeKey={tab}
        onChange={(k) => setParams(k === MY_EVENTS_TAB.UPCOMING ? {} : { tab: k }, { replace: true })}
        destroyOnHidden
        items={[
          { key: MY_EVENTS_TAB.UPCOMING, label: L.tabUpcoming, children: <UpcomingList /> },
          { key: MY_EVENTS_TAB.PAST, label: L.tabPast, children: <PastAttendanceTable /> },
        ]}
      />
    </>
  );
}
