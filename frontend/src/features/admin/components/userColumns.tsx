import { Button, Flex, Tag, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { ROLE, ROLE_LABEL } from '@/shared/constants/roles';
import type { User } from '@/shared/schemas';
import { FONT, PALETTE, SPACE } from '@/shared/theme/tokens';
import { hasRole, primaryRole } from '@/shared/utils/roles';
import { USER_ADMIN_LABEL as L } from '../constants/labels';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono }}>{v}</span>;
const tag = (mau: { color: string; background: string; borderColor: string }) => ({ ...mau, marginInlineEnd: 0 });
const XANH = { color: PALETTE.success, background: PALETTE.successBg, borderColor: PALETTE.successBorder };
const DO = { color: PALETTE.error, background: PALETTE.errorBg, borderColor: PALETTE.errorBorder };
const VANG = { color: PALETTE.warning, background: PALETTE.warningBg, borderColor: PALETTE.warningBorder };
const CHINH = { color: PALETTE.primary, background: PALETTE.primaryBg, borderColor: PALETTE.primaryBorder };

export type UserAction = 'khoa' | 'reset' | 'quyen';

/**
 * Cot bang tai khoan (MH-11). Nut bi khoa luon kem Tooltip noi VI SAO — day chi la giao dien,
 * may chu tu choi cung cac thao tac do (tu khoa, tu reset, Admin kiem vai tro).
 */
export function userColumns(toiId: string | undefined, onAction: (kieu: UserAction, nguoi: User) => void): ColumnsType<User> {
  return [
    {
      title: L.fullName,
      dataIndex: 'fullName',
      key: 'fullName',
      render: (ten: string, row) => (
        <Flex gap={SPACE.xs} align="center">
          <span>{ten}</span>
          {row.id === toiId ? <Tag style={tag(CHINH)}>{L.selfBadge}</Tag> : null}
        </Flex>
      ),
    },
    { title: L.email, dataIndex: 'email', key: 'email', render: (v: string) => mono(v) },
    { title: L.studentCode, dataIndex: 'studentCode', key: 'studentCode', render: (v: string | null) => (v ? mono(v) : '—') },
    {
      title: L.role,
      dataIndex: 'roles',
      key: 'roles',
      // Vai tro cong don: hien vai tro dai dien (nguoi quan ly cung la nguoi tham gia).
      render: (r: User['roles']) => ROLE_LABEL[primaryRole(r)],
    },
    {
      title: L.status,
      key: 'status',
      render: (_, row) => (
        <Flex gap={SPACE.xs} wrap>
          {/* Trang thai luon kem CHU, doc duoc ca khi in den trang (CLAUDE.md muc 11). */}
          <Tag style={tag(row.isActive ? XANH : DO)}>{row.isActive ? L.active : L.locked}</Tag>
          {row.mustChangePassword ? <Tag style={tag(VANG)}>{L.tempPassword}</Tag> : null}
        </Flex>
      ),
    },
    { title: L.createdAt, dataIndex: 'createdAt', key: 'createdAt', render: (v: string) => mono(dayjs(v).format('DD/MM/YYYY')) },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, row) => {
        const laToi = row.id === toiId;
        const laAdmin = !hasRole(row, ROLE.PARTICIPANT);
        const laQuanLy = hasRole(row, ROLE.ORGANIZER);
        return (
          <Flex gap={SPACE.xs} justify="flex-end">
            <Tooltip title={laAdmin ? L.adminNoRole : undefined}>
              <Button type="link" size="small" disabled={laAdmin} onClick={() => onAction('quyen', row)}>
                {laQuanLy ? L.revokeOrganizer : L.grantOrganizer}
              </Button>
            </Tooltip>
            <Tooltip title={laToi ? L.cannotSelfLock : undefined}>
              <Button type="link" size="small" danger={row.isActive} disabled={laToi} onClick={() => onAction('khoa', row)}>
                {row.isActive ? L.lock : L.unlock}
              </Button>
            </Tooltip>
            <Tooltip title={laToi ? L.cannotSelfReset : undefined}>
              <Button type="link" size="small" disabled={laToi} onClick={() => onAction('reset', row)}>
                {L.reset}
              </Button>
            </Tooltip>
          </Flex>
        );
      },
    },
  ];
}
