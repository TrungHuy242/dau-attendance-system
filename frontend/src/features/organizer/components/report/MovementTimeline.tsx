import { useState } from 'react';
import { Button, Drawer, Flex, Skeleton, Timeline, Typography } from 'antd';
import { DeleteOutlined, LoginOutlined, LogoutOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { SourceTag } from '@/shared/components/SourceTag';
import { MOVEMENT_DIRECTION, MOVEMENT_DIRECTION_LABEL, MOVEMENT_MANUAL_REASON_LABEL } from '@/shared/constants/attendance';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { REPORT_LABEL as L } from '../../constants/labels';
import { useMovements } from '../../hooks/useReport';
import { MovementEditModals, type HopSuaLuot } from './MovementEditModals';

/** Be ngang ngan keo: du cho gio + nhan + ly do mot dong. */
const RONG_NGAN_KEO = 420;

interface Props {
  /** null = dong. */
  recordId: string | null;
  fullName: string;
  onClose: () => void;
  /** BR-67: Truong ban + phien da xac nhan -> them / xoa luot (may chu van kiem). */
  canEdit?: boolean;
}

/**
 * Dong thoi gian ra / vao cua MOT nguoi (docs/09 muc 5) — mo tu bang MH-25 bang `recordId` lay tu chinh phan hoi
 * bao cao (CLAUDE.md muc 12). Moi luot: gio, huong (bieu tuong + chu), nguon, nguyen nhan / ly do neu thu cong.
 */
export function MovementTimeline({ recordId, fullName, onClose, canEdit = false }: Props) {
  const q = useMovements(recordId);
  const [hop, setHop] = useState<HopSuaLuot>(null);
  const cuoi = q.data?.[q.data.length - 1];

  let than;
  if (q.isError) than = <ErrorState title={L.timelineError} description={L.errorDescription} onRetry={() => void q.refetch()} />;
  else if (q.isPending) than = <Skeleton active paragraph={{ rows: 4 }} />;
  else if (q.data.length === 0) than = <EmptyState description={L.timelineEmpty} />;
  else
    than = (
      <Timeline
        items={q.data.map((m) => {
          const vao = m.direction === MOVEMENT_DIRECTION.IN;
          return {
            key: m.id,
            dot: vao ? <LoginOutlined /> : <LogoutOutlined />,
            color: vao ? PALETTE.primary : PALETTE.slate,
            children: (
              <>
                <Typography.Text strong>
                  <span style={{ fontFamily: FONT.mono }}>{dayjs(m.at).format('HH:mm')}</span> ·{' '}
                  {m.isFirst ? L.timelineFirst : MOVEMENT_DIRECTION_LABEL[m.direction]}
                </Typography.Text>{' '}
                <SourceTag source={m.source} />
                {m.manualReason ? (
                  <div style={{ fontSize: FONT_SIZE.sm }}>{MOVEMENT_MANUAL_REASON_LABEL[m.manualReason]}</div>
                ) : null}
                {m.reasonNote ? <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>{m.reasonNote}</Typography.Text> : null}
                {m.actorName ? (
                  <div>
                    <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
                      {L.timelineBy(m.actorName)}
                    </Typography.Text>
                  </div>
                ) : null}
                {canEdit && !m.isFirst ? (
                  <Button type="link" size="small" danger icon={<DeleteOutlined />} style={{ paddingInline: 0 }} onClick={() => setHop({ kind: 'delete', movement: m })}>
                    {L.timelineDelete}
                  </Button>
                ) : null}
              </>
            ),
          };
        })}
      />
    );

  return (
    <Drawer open={recordId !== null} title={L.timelineTitle(fullName)} width={RONG_NGAN_KEO} onClose={onClose} destroyOnHidden>
      {canEdit && recordId && q.data && q.data.length > 0 ? (
        <Flex vertical gap={SPACE.sm} style={{ marginBottom: SPACE.base }}>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.timelineEditHint}
          </Typography.Text>
          <Button icon={<PlusOutlined />} style={{ alignSelf: 'flex-start' }} onClick={() => setHop({ kind: 'add' })}>
            {L.timelineAdd}
          </Button>
        </Flex>
      ) : null}
      {than}
      {canEdit && recordId ? (
        <MovementEditModals
          recordId={recordId}
          hop={hop}
          huongGoiY={cuoi?.direction === MOVEMENT_DIRECTION.IN ? MOVEMENT_DIRECTION.OUT : MOVEMENT_DIRECTION.IN}
          onClose={() => setHop(null)}
        />
      ) : null}
    </Drawer>
  );
}
