import { useState } from 'react';
import { Alert, App, Button, Flex } from 'antd';
import { EditOutlined, HistoryOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { DataTable } from '@/shared/components/DataTable';
import type { AttendanceRecord, Session } from '@/shared/schemas';
import { PALETTE, SPACE } from '@/shared/theme/tokens';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { useUpdateAttendance } from '../../hooks/useReviewSession';
import { ChangeHistoryDrawer } from './ChangeHistoryDrawer';
import { EditRecordModal } from './EditRecordModal';
import type { PresenceView } from './PresenceCell';
import { baseColumns, mono } from './reviewColumns';

interface Props {
  session: Session;
  records: AttendanceRecord[];
  presence: PresenceView;
}

/**
 * Buoi DA XAC NHAN — UC-12. Chi doc; moi thay doi di qua "Sua" (ReasonModal, BR-07)
 * va de lai dau vet o "Lich su".
 */
export function ConfirmedReview({ session, records, presence }: Props) {
  const { message } = App.useApp();
  const [dangSua, setDangSua] = useState<AttendanceRecord | null>(null);
  const [xemLichSu, setXemLichSu] = useState<AttendanceRecord | null>(null);
  const capNhat = useUpdateAttendance(session.id);

  const columns: ColumnsType<AttendanceRecord> = [
    ...baseColumns(session, presence),
    {
      title: L.absentPeriods,
      dataIndex: 'absentPeriods',
      key: 'absentPeriods',
      align: 'right',
      render: (v: number) => mono(v),
    },
    {
      title: L.excused,
      dataIndex: 'excused',
      key: 'excused',
      // Chi hien khi co phep; dong khong phep de trong (ngoai le moi can noi len).
      render: (v: boolean) => (v ? L.excusedYes : null),
    },
    {
      title: L.actions,
      key: 'actions',
      render: (_, r) => (
        <Flex gap={SPACE.xs} wrap={false}>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => setDangSua(r)}>
            {L.edit}
          </Button>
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
        description={L.confirmedDesc}
        // Mau nen do AntD tu suy tu colorSuccess ra mot mang xanh xam dam — ghim ve token.
        style={{ background: PALETTE.successBg, borderColor: PALETTE.successBorder }}
      />

      <DataTable<AttendanceRecord> rowKey="id" columns={columns} dataSource={records} pageSize={false} />

      {dangSua ? (
        <EditRecordModal
          key={dangSua.id}
          record={dangSua}
          periods={session.periods}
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
