import { Button, Dropdown, Flex, Tag, Typography, type MenuProps } from 'antd';
import { MoreOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { ROLE, ROLE_LABEL } from '@/shared/constants/roles';
import type { User } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { hasRole, primaryRole } from '@/shared/utils/roles';
import { USER_ADMIN_LABEL as L } from '../constants/labels';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono }}>{v}</span>;
const tag = (mau: { color: string; background: string; borderColor: string }) => ({ ...mau, marginInlineEnd: 0 });
const XANH = { color: PALETTE.success, background: PALETTE.successBg, borderColor: PALETTE.successBorder };
const DO = { color: PALETTE.error, background: PALETTE.errorBg, borderColor: PALETTE.errorBorder };
const VANG = { color: PALETTE.warning, background: PALETTE.warningBg, borderColor: PALETTE.warningBorder };
const CHINH = { color: PALETTE.primary, background: PALETTE.primaryBg, borderColor: PALETTE.primaryBorder };

export type UserAction = 'khoa' | 'reset' | 'quyen';
const laThaoTac = (k: string): k is UserAction => k === 'khoa' || k === 'reset' || k === 'quyen';

/** Ly do muc bi khoa: xuong dong trong menu thay vi keo menu rong het man. */
const LY_DO_MAX_WIDTH = 260;

/** Muc menu bi khoa luon kem ly do BANG CHU ngay duoi (thay Tooltip — menu dong lai la mat Tooltip). */
function nhanMuc(nhan: string, lyDo: string | null) {
  if (!lyDo) return nhan;
  return (
    <Flex vertical>
      <span>{nhan}</span>
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs, maxWidth: LY_DO_MAX_WIDTH, whiteSpace: 'normal' }}>
        {lyDo}
      </Typography.Text>
    </Flex>
  );
}

/**
 * Cot bang tai khoan (MH-11). Muc thao tac bi khoa luon kem chu noi VI SAO — day chi la giao dien,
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
      // Mot nut "⋯" moi dong thay 3 lien ket: 20 dong x 3 = 60 lien ket, chu do "Khoa" day dac (ra soat 24/11/2026).
      render: (_, row) => {
        const laToi = row.id === toiId;
        const laAdmin = !hasRole(row, ROLE.PARTICIPANT);
        const laQuanLy = hasRole(row, ROLE.ORGANIZER);
        const items: MenuProps['items'] = [
          {
            key: 'quyen',
            label: nhanMuc(laQuanLy ? L.revokeOrganizer : L.grantOrganizer, laAdmin ? L.adminNoRole : null),
            disabled: laAdmin,
          },
          {
            key: 'reset',
            label: nhanMuc(L.reset, laToi ? L.cannotSelfReset : null),
            disabled: laToi,
          },
          { type: 'divider' },
          {
            key: 'khoa',
            label: nhanMuc(row.isActive ? L.lock : L.unlock, laToi ? L.cannotSelfLock : null),
            danger: row.isActive && !laToi,
            disabled: laToi,
          },
        ];
        return (
          <Dropdown
            trigger={['click']}
            placement="bottomRight"
            menu={{
              items,
              onClick: ({ key }) => {
                if (laThaoTac(key)) onAction(key, row);
              },
            }}
          >
            <Button type="text" size="small" icon={<MoreOutlined />} aria-label={L.rowActions(row.fullName)} />
          </Dropdown>
        );
      },
    },
  ];
}
