import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import type { Invitation } from '@/shared/schemas';
import { FONT } from '@/shared/theme/tokens';
import { INVITATIONS_TAB_LABEL as L } from '../../constants/labels';

const gio = (v: string | null) =>
  v ? <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{dayjs(v).format('HH:mm DD/MM')}</span> : '—';

/**
 * Cot Gio vao / Gio ra cua danh sach khach moi (docs/09 muc 7). Gio vao = luot VAO dau tien; gio ra chi co khi khach
 * DANG o ngoai (vao lai thi trong). Tach rieng de InvitationsTab duoi 250 dong.
 */
export const invitationTimeColumns: ColumnsType<Invitation> = [
  {
    title: L.colCheckedIn,
    dataIndex: 'checkedInAt',
    key: 'checkedInAt',
    render: gio,
    sorter: (a, b) => (a.checkedInAt ?? '').localeCompare(b.checkedInAt ?? ''),
  },
  {
    title: L.colCheckedOut,
    dataIndex: 'checkedOutAt',
    key: 'checkedOutAt',
    render: gio,
  },
];
