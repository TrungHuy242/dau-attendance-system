import { Button, Flex, Typography } from 'antd';
import { LoginOutlined, LogoutOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import {
  ATTENDANCE_SOURCE_LABEL,
  MOVEMENT_DIRECTION,
  MOVEMENT_DIRECTION_LABEL,
  MOVEMENT_MANUAL_REASON_LABEL,
  type MovementManualReason,
} from '@/shared/constants/attendance';
import type { MovementLogRow } from '@/shared/schemas';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { MOVEMENT_LOG_LABEL as L } from '../../constants/labels';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;

/** Ten cua / tram cua mot luot — dung chung cho cot va bo loc. */
export const tenCua = (r: MovementLogRow) => r.stationLabel ?? (r.firstIn ? L.doorFirstIn : L.doorLaptop);

/**
 * Cot bang "Nhat ky ra/vao" (docs/09 muc 5b). Huong co CHU + bieu tuong (khong chi mau, CLAUDE.md muc 11).
 * Tach rieng de trang duoi 250 dong.
 */
export function movementLogColumns(onOpenPerson: (r: MovementLogRow) => void): ColumnsType<MovementLogRow> {
  return [
    {
      title: L.colTime,
      dataIndex: 'at',
      key: 'at',
      width: 150,
      sorter: (a, b) => Date.parse(a.at) - Date.parse(b.at), // theo thoi diem, khong so chuoi (mui gio khac nhau)
      defaultSortOrder: 'descend',
      render: (v: string) => mono(dayjs(v).format('HH:mm:ss DD/MM')),
    },
    {
      title: L.colPerson,
      key: 'person',
      render: (_, r) => (
        <Flex vertical>
          <Button type="link" size="small" style={{ padding: 0, height: 'auto', alignSelf: 'flex-start' }} onClick={() => onOpenPerson(r)}>
            {r.fullName}
          </Button>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {r.organization}
          </Typography.Text>
        </Flex>
      ),
    },
    {
      title: L.colDirection,
      dataIndex: 'direction',
      key: 'direction',
      render: (_, r) => (
        <Flex align="center" gap={SPACE.xs}>
          {r.direction === MOVEMENT_DIRECTION.OUT ? <LogoutOutlined /> : <LoginOutlined />}
          {r.firstIn ? L.firstIn : MOVEMENT_DIRECTION_LABEL[r.direction]}
        </Flex>
      ),
    },
    { title: L.colDoor, key: 'door', render: (_, r) => tenCua(r) },
    { title: L.colSource, dataIndex: 'source', key: 'source', render: (_, r) => ATTENDANCE_SOURCE_LABEL[r.source] },
    {
      title: L.colActor,
      key: 'actor',
      render: (_, r) => {
        const nn = r.manualReason ? (MOVEMENT_MANUAL_REASON_LABEL[r.manualReason as MovementManualReason] ?? r.manualReason) : null;
        const ds = [r.actorName, nn, r.reasonNote].filter(Boolean);
        return ds.length ? ds.join(' · ') : '—';
      },
    },
  ];
}
