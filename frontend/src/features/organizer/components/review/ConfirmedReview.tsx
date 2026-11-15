import { useState } from 'react';
import { Alert, App, Button, Flex, Tooltip } from 'antd';
import { EditOutlined, HistoryOutlined, LockOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { DataTable } from '@/shared/components/DataTable';
import { useAuthStore } from '@/shared/stores/authStore';
import type { AttendanceRecord, Session } from '@/shared/schemas';
import { PALETTE, SPACE } from '@/shared/theme/tokens';
import type { EventPermissions } from '@/shared/utils/eventAccess';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { useUpdateAttendance } from '../../hooks/useReviewSession';
import { ChangeHistoryDrawer } from './ChangeHistoryDrawer';
import { EditRecordModal } from './EditRecordModal';
import { baseColumns } from './reviewColumns';

interface Props {
  session: Session;
  records: AttendanceRecord[];
  permissions: EventPermissions;
}

/**
 * Phien DA XAC NHAN — UC-17. Chi doc; moi thay doi di qua "Sua" (ReasonModal, BR-19) va de
 * lai dau vet o "Lich su". BR-18: ban ghi cua chinh nguoi quan ly khong co nut Sua — may chu
 * van chan, day chi la giao dien.
 */
export function ConfirmedReview({ session, records, permissions }: Props) {
  const { message } = App.useApp();
  const selfId = useAuthStore((s) => s.user?.id);
  const [dangSua, setDangSua] = useState<AttendanceRecord | null>(null);
  const [xemLichSu, setXemLichSu] = useState<AttendanceRecord | null>(null);
  const capNhat = useUpdateAttendance(session.id);

  const columns: ColumnsType<AttendanceRecord> = [
    ...baseColumns(),
    {
      title: L.actions,
      key: 'actions',
      render: (_, r) => (
        <Flex gap={SPACE.xs} wrap={false}>
          {permissions.canEditAttendance ? (
            r.participantId === selfId ? (
              <Tooltip title={L.selfLocked}>
                <Button type="link" size="small" icon={<LockOutlined />} disabled aria-label={L.selfLocked}>
                  {L.edit}
                </Button>
              </Tooltip>
            ) : (
              <Button type="link" size="small" icon={<EditOutlined />} onClick={() => setDangSua(r)}>
                {L.edit}
              </Button>
            )
          ) : null}
          {/* Chi hien khi DA co lan sua — nut mo ra mot lich su rong la nut thua. */}
          {r.hasCorrections ? (
            <Button type="link" size="small" icon={<HistoryOutlined />} onClick={() => setXemLichSu(r)}>
              {L.history}
            </Button>
          ) : null}
        </Flex>
      ),
    },
  ];

  return (
    <Flex vertical gap={SPACE.base}>
      <Alert
        type="success"
        showIcon
        message={L.confirmedTitle(session.confirmedAt ? dayjs(session.confirmedAt).format('HH:mm DD/MM/YYYY') : '—')}
        // Mau nen do AntD tu suy tu colorSuccess ra mot mang xanh xam dam — ghim ve token.
        style={{ background: PALETTE.successBg, borderColor: PALETTE.successBorder }}
      />

      <DataTable<AttendanceRecord> rowKey="id" columns={columns} dataSource={records} pageSize={false} />

      {dangSua ? (
        <EditRecordModal
          key={dangSua.id}
          record={dangSua}
          submitting={capNhat.isPending}
          onCancel={() => setDangSua(null)}
          onSubmit={(patch) =>
            capNhat.mutate(
              { recordId: dangSua.id, patch },
              {
                onSuccess: () => {
                  setDangSua(null);
                  message.success(L.editDone);
                },
                onError: (e) => message.error(apiErrorMessage(e, L.editFailTitle)),
              },
            )
          }
        />
      ) : null}

      <ChangeHistoryDrawer record={xemLichSu} onClose={() => setXemLichSu(null)} />
    </Flex>
  );
}
