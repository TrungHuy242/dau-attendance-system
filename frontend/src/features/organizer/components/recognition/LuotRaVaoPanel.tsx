import { useMemo, useState } from 'react';
import { Flex, Input, Skeleton, Typography } from 'antd';
import { LoginOutlined, LogoutOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { SourceTag } from '@/shared/components/SourceTag';
import { MOVEMENT_DIRECTION, MOVEMENT_DIRECTION_LABEL } from '@/shared/constants/attendance';
import { FONT, FONT_SIZE, PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';
import { MOVEMENT_LOG_LABEL as ML, RECOGNITION_LABEL as L } from '../../constants/labels';
import { useEventMovements } from '../../hooks/useReport';
import { tenCua } from '../report/movementLogColumns';

/** Phien dang chay: hoi lai nhanh de luot moi (ca o tram dien thoai) hien gan nhu ngay. */
const LAM_MOI_MS = 3000;

/**
 * N12 (28/11/2026) — DU cac luot vao / ra cua phien tren man check-in (the "Luot ra/vao" o cot phai), moi nhat o tren.
 * Bo sung cho dai "5 luot gan nhat" (van giu, khong tu mat — CLAUDE.md muc 8): dai do chi 5 luot cua laptop nay, danh
 * sach nay lay tu may chu nen co ca luot o tram dien thoai va luot thu cong. Chi ho ten + don vi (BR-16, BR-58).
 */
export function LuotRaVaoPanel({ eventId }: { eventId: string }) {
  const q = useEventMovements(eventId, LAM_MOI_MS);
  const [tim, setTim] = useState('');

  const ds = useMemo(() => {
    const t = tim.trim().toLowerCase();
    return [...(q.data ?? [])]
      .filter((r) => !t || r.fullName.toLowerCase().includes(t))
      // So theo THOI DIEM, khong so chuoi: chuoi ISO khac mui gio (+07:00 / +00:00) so chuoi se sai thu tu.
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }, [q.data, tim]);

  if (q.isError) return <ErrorState title={L.movementsError} description={ML.errorDescription} onRetry={() => void q.refetch()} />;
  if (q.isPending) return <Skeleton active paragraph={{ rows: 6 }} />;

  return (
    <Flex vertical gap={SPACE.sm}>
      <Input
        allowClear
        size="small"
        prefix={<SearchOutlined />}
        placeholder={L.movementsSearch}
        aria-label={L.movementsSearch}
        value={tim}
        onChange={(e) => setTim(e.target.value)}
      />
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
        {L.movementsCount(ds.length)}
      </Typography.Text>
      {ds.length === 0 ? (
        <EmptyState description={q.data.length === 0 ? L.movementsEmpty : L.movementsEmptyFiltered} />
      ) : (
        <Flex vertical data-testid="ds-luot-ra-vao">
          {ds.map((r) => {
            const ra = r.direction === MOVEMENT_DIRECTION.OUT;
            return (
              <Flex
                key={`${r.recordId}-${r.at}-${r.direction}`}
                data-at={r.at}
                vertical
                gap={2}
                style={{ padding: `${SPACE.xs}px 0`, borderBottom: `${STROKE.hairline}px solid ${PALETTE.border}` }}
              >
                <Flex align="center" gap={SPACE.xs} wrap>
                  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{dayjs(r.at).format('HH:mm:ss')}</span>
                  {/* Huong co CHU + bieu tuong, khong chi mau (CLAUDE.md muc 11). */}
                  <Typography.Text strong>
                    {ra ? <LogoutOutlined /> : <LoginOutlined />} {r.firstIn ? ML.firstIn : MOVEMENT_DIRECTION_LABEL[r.direction]}
                  </Typography.Text>
                  <SourceTag source={r.source} />
                </Flex>
                <Typography.Text ellipsis>{r.fullName}</Typography.Text>
                <Typography.Text type="secondary" ellipsis style={{ fontSize: FONT_SIZE.xs }}>
                  {r.organization} · {tenCua(r)}
                </Typography.Text>
              </Flex>
            );
          })}
        </Flex>
      )}
    </Flex>
  );
}
