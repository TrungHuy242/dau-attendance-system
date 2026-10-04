import { Drawer, Flex, Skeleton, Timeline, Typography } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FACE_CORRECTION_KIND_LABEL } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { useAttendanceChanges } from '../../hooks/useReviewSession';
import { mono } from './reviewColumns';
import { fieldLabel, formatChangeValue, groupChanges, type ChangeGroup } from './reviewLogic';

/** Do rong ngan kieu AntD — Drawer mac dinh 378px, qua hep cho dong "cu -> moi" kem ly do. */
const RONG = 480;

/**
 * Lich su sua mot ban ghi — BR-19: gia tri cu -> moi, ly do, nguoi sua, thoi diem.
 * Ban cua khoi Nguoi quan ly; AuditLogDrawer cua Admin khong import cheo duoc (CLAUDE.md muc 3).
 */
export function ChangeHistoryDrawer({ record, onClose }: { record: AttendanceRecord | null; onClose: () => void }) {
  const q = useAttendanceChanges(record?.id ?? null);

  return (
    <Drawer
      open={record !== null}
      width={RONG}
      title={record ? L.historyTitle(`${record.fullName} · ${record.organization}`) : ''}
      onClose={onClose}
      destroyOnHidden
    >
      {q.isError ? (
        <ErrorState title={L.historyError} description={L.errorDescription} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : q.data.length === 0 ? (
        <EmptyState description={L.historyEmpty} />
      ) : (
        // Moi nhat len dau: nguoi quan ly mo lich su thuong de xem lan sua vua roi.
        <Timeline items={groupChanges(q.data).map((g) => ({ key: g.key, children: <LanSua g={g} /> }))} />
      )}
    </Drawer>
  );
}

/** Mot lan sua: moc thoi gian + nguoi sua, tung truong cu -> moi, roi ly do. */
function LanSua({ g }: { g: ChangeGroup }) {
  return (
    <Flex vertical gap={SPACE.xs}>
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
        {mono(dayjs(g.changedAt).format('DD/MM/YYYY HH:mm'))} · {L.historyBy(g.changedByName)}
      </Typography.Text>
      {g.changes.map((c) => (
        <span key={c.id}>
          <Typography.Text strong>{fieldLabel(c.field)}:</Typography.Text>{' '}
          {/* Gach ngang gia tri cu: kenh thu hai ngoai mau chu phu, in den trang van doc duoc. */}
          <Typography.Text delete type="secondary">
            {formatChangeValue(c.field, c.oldValue)}
          </Typography.Text>{' '}
          <ArrowRightOutlined aria-hidden /> <Typography.Text>{formatChangeValue(c.field, c.newValue)}</Typography.Text>
        </span>
      ))}
      {/* Truong co cau truc (BR-19), khong chi nam trong chu ly do. */}
      {g.faceCorrectionKind ? (
        <span>
          <Typography.Text strong>{L.historyFaceKind}:</Typography.Text>{' '}
          {FACE_CORRECTION_KIND_LABEL[g.faceCorrectionKind]}
        </span>
      ) : null}
      <Typography.Text type="secondary">
        {L.historyReason}: “{g.reason}”
      </Typography.Text>
    </Flex>
  );
}
