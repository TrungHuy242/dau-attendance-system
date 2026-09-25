import { useState } from 'react';
import { Flex, Typography } from 'antd';
import dayjs from 'dayjs';
import type { PresenceInterval, PresenceSummary, Session } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import { PRESENCE_LABEL as L } from '../../constants/labels';

/** Cot ten va cot thoi luong co do rong co dinh, de cac thanh thang hang giua cac dong. */
const COT_TEN = 240;
const COT_SO = 120;
const CAO_THANH = SPACE.md;
/** Moc truc thoi gian moi 30 phut. */
const BUOC_MOC_PHUT = 30;

interface Props {
  session: Session;
  intervals: PresenceInterval[];
  summary: PresenceSummary[];
  names: Map<string, { code: string; name: string }>;
}

/**
 * Timeline CHI XEM (ban toi gian, 25/09/2026). Moi SV mot hang; moi khoang "trong
 * phong" la mot thanh tren truc tu luc mo toi luc dong buoi. Thanh xam trung tinh,
 * khong dung mau chinh — 40 hang thanh xanh la vuot ngan sach accent.
 * Sua su kien o bang ben duoi (ReasonModal), khong keo tha tren timeline.
 */
export function PresenceTimeline({ session, intervals, summary, names }: Props) {
  const dau = Date.parse(session.openedAt);
  // Buoi con mo: truc keo toi luc MO man hinh — chot mot lan, khong doi moi lan ve.
  const [luocMo] = useState(() => Date.now());
  const cuoi = session.closedAt ? Date.parse(session.closedAt) : luocMo;
  const dai = Math.max(1, cuoi - dau);
  const pct = (t: number) => `${(((Math.min(Math.max(t, dau), cuoi) - dau) / dai) * 100).toFixed(2)}%`;

  const moc: number[] = [];
  for (let t = dau; t <= cuoi; t += BUOC_MOC_PHUT * 60_000) moc.push(t);

  const dong = [...summary].sort((a, b) =>
    (names.get(a.studentId)?.code ?? a.studentId).localeCompare(names.get(b.studentId)?.code ?? b.studentId),
  );

  return (
    <Flex vertical gap={SPACE.xs}>
      {/* Truc thoi gian */}
      <Flex gap={SPACE.base}>
        <div style={{ width: COT_TEN, flex: 'none' }} />
        <div style={{ position: 'relative', flex: 1, height: SPACE.lg }}>
          {moc.map((t) => (
            <span
              key={t}
              style={{
                position: 'absolute',
                left: pct(t),
                transform: 'translateX(-50%)',
                fontFamily: FONT.mono,
                fontSize: FONT_SIZE.xs,
                color: PALETTE.textTertiary,
              }}
            >
              {dayjs(t).format('HH:mm')}
            </span>
          ))}
        </div>
        <div style={{ width: COT_SO, flex: 'none' }} />
      </Flex>

      {dong.map((s) => {
        const ten = names.get(s.studentId);
        return (
          <Flex key={s.studentId} gap={SPACE.base} align="center" data-testid="hang-timeline">
            <span style={{ width: COT_TEN, flex: 'none', minWidth: 0, fontSize: FONT_SIZE.sm }}>
              <span style={{ fontFamily: FONT.mono }}>{ten?.code ?? '—'}</span> {ten?.name ?? ''}
            </span>
            <div
              style={{
                position: 'relative',
                flex: 1,
                height: CAO_THANH,
                background: PALETTE.bgMuted,
                border: `${STROKE.hairline}px solid ${PALETTE.border}`,
                borderRadius: RADIUS.sm,
              }}
            >
              {intervals
                .filter((i) => i.studentId === s.studentId)
                .map((i) => {
                  const bd = Date.parse(i.startedAt);
                  const kt = i.endedAt ? Date.parse(i.endedAt) : cuoi;
                  return (
                    <div
                      key={i.startedAt}
                      title={`${L.inside}: ${dayjs(bd).format('HH:mm')}–${dayjs(kt).format('HH:mm')}`}
                      style={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: pct(bd),
                        width: `calc(${pct(kt)} - ${pct(bd)})`,
                        background: PALETTE.borderStrong,
                        borderRadius: RADIUS.sm,
                      }}
                    />
                  );
                })}
            </div>
            <Flex vertical style={{ width: COT_SO, flex: 'none' }} align="flex-end">
              <span style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.sm }}>{L.minutes(s.presenceMinutes)}</span>
              <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
                {L.corrected(s.correctedEventCount)}
              </Typography.Text>
            </Flex>
          </Flex>
        );
      })}
    </Flex>
  );
}
