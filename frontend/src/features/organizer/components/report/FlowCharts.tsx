import { Card, Collapse, Flex, Skeleton, Table, Typography } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
  type TooltipValueType,
} from 'recharts';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import type { EventFlowBucket } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import { REPORT_LABEL as L } from '../../constants/labels';
import { useEventFlow } from '../../hooks/useReport';

/** Chieu cao hai bieu do nho dung chung truc thoi gian (small multiples — KHONG gop hai truc y). */
const CAO_DUONG = 160;
const CAO_COT = 200;
/** Net 2px cho duong, bo 4px o dau cot xa truc 0 (dataviz: marks-and-anatomy). */
const NET_DUONG = 2;
const BO_DAU_COT = RADIUS.sm;
/** Khe 2px mau nen giua hai cot ke nhau (dataviz: spacers). */
const KHE_COT = 2;

const gio = (iso: string) => dayjs(iso).format('HH:mm');
const truc = { fontSize: FONT_SIZE.xs, fill: PALETTE.textTertiary, fontFamily: FONT.mono };

/** Hang du lieu cho Recharts: luot RA ghi am de cot quay xuong duoi truc 0 (vi tri phan biet Vao / Ra, khong chi mau). */
const chuanBi = (b: EventFlowBucket[]) => b.map((x) => ({ ...x, ra: -x.outCount, nhan: gio(x.start) }));
type Hang = ReturnType<typeof chuanBi>[number];

/** Tooltip: chu dung token chu, khong to mau theo chuoi (dataviz: text wears text tokens). */
function GoiY({ active, payload }: TooltipContentProps<TooltipValueType, string | number>) {
  const h = active && payload?.[0] ? (payload[0].payload as Hang) : null;
  if (!h) return null;
  return (
    <div
      style={{
        background: PALETTE.bgContainer,
        border: `${STROKE.hairline}px solid ${PALETTE.border}`,
        borderRadius: RADIUS.base,
        padding: SPACE.sm,
        fontSize: FONT_SIZE.sm,
      }}
    >
      <div style={{ fontFamily: FONT.mono }}>{h.nhan}</div>
      <div>
        <ArrowUpOutlined /> {L.flowIn}: {h.inCount} · <ArrowDownOutlined /> {L.flowOut}: {h.outCount}
      </div>
      <div>
        {L.insideLabel}: {h.inside}
      </div>
    </div>
  );
}

/**
 * Bieu do luot vao / ra cua MH-25 (docs/09 muc 5). Hai bieu do nho chung truc thoi gian:
 * (1) so nguoi DANG TRONG hoi truong — mot chuoi, ten nam o tieu de;
 * (2) luot VAO (len, tren truc 0) / RA (xuong, duoi truc 0) moi khoang — vi tri + chu giai + mui ten, mau chi la ma phu.
 * Bang so lieu ben duoi cho nguoi khong doc duoc bieu do.
 */
export function FlowCharts({ eventId }: { eventId: string }) {
  const q = useEventFlow(eventId);

  if (q.isError) return <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />;
  if (q.isPending) return <Skeleton active paragraph={{ rows: 6 }} />;
  if (q.data.buckets.length === 0) return <EmptyState description={L.flowEmpty} />;

  const du = chuanBi(q.data.buckets);
  const luoi = <CartesianGrid vertical={false} stroke={PALETTE.border} strokeWidth={STROKE.hairline} />;
  const x = <XAxis dataKey="nhan" tick={truc} tickLine={false} axisLine={{ stroke: PALETTE.border }} minTickGap={SPACE.lg} />;

  return (
    <Flex vertical gap={SPACE.base}>
      <Card size="small" title={L.flowInsideTitle}>
        <ResponsiveContainer width="100%" height={CAO_DUONG}>
          <LineChart data={du} margin={{ top: SPACE.sm, right: SPACE.base, left: 0, bottom: 0 }}>
            {luoi}
            {x}
            <YAxis allowDecimals={false} tick={truc} tickLine={false} axisLine={false} width={SPACE.xl} />
            <Tooltip content={GoiY} cursor={{ stroke: PALETTE.borderStrong }} />
            <Line type="stepAfter" dataKey="inside" stroke={PALETTE.primary} strokeWidth={NET_DUONG} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </Card>

      <Card
        size="small"
        title={L.flowBarsTitle(q.data.bucketMinutes)}
        extra={
          // Chu giai: vi tri + mui ten + chu, khong chi o mau.
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            <span style={{ color: PALETTE.primary }}>■</span> <ArrowUpOutlined /> {L.flowIn}
            {'   '}
            <span style={{ color: PALETTE.slate }}>■</span> <ArrowDownOutlined /> {L.flowOut}
          </Typography.Text>
        }
      >
        <ResponsiveContainer width="100%" height={CAO_COT}>
          <BarChart data={du} stackOffset="sign" margin={{ top: SPACE.sm, right: SPACE.base, left: 0, bottom: 0 }} barCategoryGap={KHE_COT}>
            {luoi}
            {x}
            <YAxis allowDecimals={false} tick={truc} tickLine={false} axisLine={false} width={SPACE.xl} tickFormatter={(v: number) => String(Math.abs(v))} />
            <ReferenceLine y={0} stroke={PALETTE.borderStrong} />
            <Tooltip content={GoiY} cursor={{ fill: PALETTE.bgMuted }} />
            <Bar dataKey="inCount" stackId="luot" fill={PALETTE.primary} radius={[BO_DAU_COT, BO_DAU_COT, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="ra" stackId="luot" fill={PALETTE.slate} radius={[0, 0, BO_DAU_COT, BO_DAU_COT]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Collapse
        size="small"
        items={[
          {
            key: 'bang',
            label: L.flowTable,
            children: (
              <Table<EventFlowBucket>
                size="small"
                rowKey="start"
                pagination={false}
                dataSource={q.data.buckets.filter((b) => b.inCount + b.outCount > 0)}
                columns={[
                  { title: L.flowAt, dataIndex: 'start', render: (v: string) => <span style={{ fontFamily: FONT.mono }}>{gio(v)}</span> },
                  { title: L.flowIn, dataIndex: 'inCount', align: 'right' },
                  { title: L.flowOut, dataIndex: 'outCount', align: 'right' },
                  { title: L.insideLabel, dataIndex: 'inside', align: 'right' },
                ]}
              />
            ),
          },
        ]}
      />
    </Flex>
  );
}
