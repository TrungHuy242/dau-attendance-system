import { useEffect, useMemo } from 'react';
import { Flex, Tag, Typography } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { MOVEMENT_DIRECTION } from '@/shared/constants/attendance';
import { RECOGNIZE_OUTCOME_LABEL } from '@/shared/constants/recognition';
import type { Station } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { useStationFrame } from '../../hooks/useStations';
import { DoorLabel } from './DoorLabel';

interface Props {
  sessionId: string;
  station: Station;
  /** Chong gia mao cua cua tram nay dang bat? (BR-74) */
  liveness: boolean;
}

/**
 * Mot o camera cua tram dien thoai tren man quan ly (docs/09 muc 3.4, BR-76): nhan CUA VAO / CUA RA, hinh moi nhat
 * (~1 hinh / giay, lay qua may chu), ket qua nhan dien moi nhat (chi ho ten + don vi, BR-16).
 *
 * Anh chi la object URL TRONG BO NHO: thu hoi ngay khi co khung moi hoac o dong (CLAUDE.md muc 7 — khong luu anh).
 */
export function StationCameraTile({ sessionId, station, liveness }: Props) {
  const khung = useStationFrame(sessionId, station.id, station.online);
  const blob = station.hasFrame ? khung.data : undefined;
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  const kq = station.lastResult;

  return (
    <Flex
      vertical
      style={{
        border: `${STROKE.hairline}px solid ${PALETTE.border}`,
        borderRadius: RADIUS.lg,
        background: PALETTE.bgContainer,
        overflow: 'hidden',
        minWidth: 0,
      }}
    >
      <Flex align="center" justify="space-between" gap={SPACE.sm} wrap style={{ padding: `${SPACE.sm}px ${SPACE.md}px` }}>
        <DoorLabel direction={station.direction} />
        <Typography.Text ellipsis style={{ minWidth: 0 }}>
          {station.label}
        </Typography.Text>
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
          {station.online ? L.tileOnline : L.tileOffline}
        </Typography.Text>
      </Flex>
      {/* Khung ti le CO DINH; anh dat tuyet doi ben trong — de anh (flex item) khong keo khung cao qua 16:9. */}
      <Flex align="center" justify="center" style={{ position: 'relative', aspectRatio: '16 / 9', background: PALETTE.bgMuted }}>
        {url ? (
          <img
            src={url}
            alt={`${station.direction === MOVEMENT_DIRECTION.OUT ? L.doorOut : L.doorIn} · ${station.label}`}
            // contain: dien thoai chup DOC (3:4) — hien tron khung, khong cat mat nguoi o mep.
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
          />
        ) : (
          <Typography.Text type="secondary">{L.tileNoFrame}</Typography.Text>
        )}
      </Flex>
      <Flex vertical gap={SPACE.xs} style={{ padding: `${SPACE.sm}px ${SPACE.md}px` }} aria-live="polite">
        {kq ? (
          <Typography.Text>
            <Typography.Text strong>{RECOGNIZE_OUTCOME_LABEL[kq.outcome]}</Typography.Text>
            {kq.fullName ? ` · ${kq.fullName}` : ''}
            {kq.organization ? ` (${kq.organization})` : ''}
            <Typography.Text type="secondary" style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.sm }}>
              {' '}
              {dayjs(kq.at).format('HH:mm:ss')}
            </Typography.Text>
          </Typography.Text>
        ) : (
          <Typography.Text type="secondary">{L.tileNoResult}</Typography.Text>
        )}
        {liveness ? null : (
          <Tag color="warning" icon={<WarningOutlined />} style={{ alignSelf: 'flex-start' }}>
            {L.livenessOff}
          </Tag>
        )}
      </Flex>
    </Flex>
  );
}
