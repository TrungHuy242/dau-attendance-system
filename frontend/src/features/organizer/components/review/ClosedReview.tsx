import { useState } from 'react';
import { Alert, App, Button, Flex } from 'antd';
import { CheckOutlined, EditOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { setScopedData } from '@/shared/api/scopedQuery';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DataTable } from '@/shared/components/DataTable';
import { ATTENDANCE_STATUS } from '@/shared/constants/attendance';
import type { AttendanceRecord, Session } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { organizerKeys } from '../../api/queryKeys';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { useManualAttendance } from '../../hooks/useRecognitionSession';
import { useConfirmSession } from '../../hooks/useReviewSession';
import { ManualAttendanceModal } from '../recognition/ManualAttendanceModal';
import { ConfirmSummary } from './ConfirmSummary';
import { baseColumns } from './reviewColumns';

interface Props {
  session: Session;
  records: AttendanceRecord[];
}

/**
 * Buoi DA DONG, chua xac nhan. GV ra soat, diem danh thu cong nguoi den muon, roi
 * xac nhan danh sach. Trang thai + nguon la du lieu cua may chu, nam trong cache
 * Query — man hinh khong giu ban sao nao (CLAUDE.md muc 8).
 */
export function ClosedReview({ session, records }: Props) {
  const { message } = App.useApp();
  const [moXacNhan, setMoXacNhan] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thuCong, setThuCong] = useState<{ lan: number; studentId: string | null } | null>(null);
  const xacNhan = useConfirmSession(session);
  const ghiThuCong = useManualAttendance(session.id);

  const dangVang = records.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT && r.source === null);
  const moThuCong = (studentId: string | null) =>
    setThuCong((cu) => ({ lan: (cu?.lan ?? 0) + 1, studentId }));

  const columns: ColumnsType<AttendanceRecord> = [
    ...baseColumns(),
    {
      title: L.actions,
      key: 'actions',
      render: (_, r) =>
        r.status === ATTENDANCE_STATUS.ABSENT && r.source === null ? (
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => moThuCong(r.studentId)}>
            {L.manual}
          </Button>
        ) : null,
    },
  ];

  return (
    <Flex vertical gap={SPACE.base}>
      <Alert type="info" showIcon message={L.closedTitle} description={L.closedDesc} />

      {loi ? (
        <Alert type="error" showIcon closable message={L.confirmFailTitle} description={loi} onClose={() => setLoi(null)} />
      ) : null}

      <Flex justify="flex-end" gap={SPACE.sm} wrap>
        <Button icon={<EditOutlined />} disabled={dangVang.length === 0} onClick={() => moThuCong(null)}>
          {L.manual}
        </Button>
        <Button
          type="primary"
          icon={<CheckOutlined />}
          onClick={() => {
            setLoi(null);
            setMoXacNhan(true);
          }}
        >
          {L.confirm}
        </Button>
      </Flex>

      <DataTable<AttendanceRecord> rowKey="id" columns={columns} dataSource={records} pageSize={false} />

      {thuCong ? (
        <ManualAttendanceModal
          key={thuCong.lan}
          open
          fullCode
          candidates={dangVang}
          initialStudentId={thuCong.studentId}
          studentPlaceholder={L.manualStudentPlaceholder}
          submitting={ghiThuCong.isPending}
          onCancel={() => setThuCong(null)}
          onSubmit={(v) =>
            ghiThuCong.mutate(v, {
              onSuccess: (rec) => {
                setScopedData<AttendanceRecord[]>(organizerKeys.sessionAttendance(session.id), (cu) =>
                  cu?.map((r) => (r.id === rec.id ? rec : r)),
                );
                setThuCong(null);
              },
              onError: (e) => message.error(apiErrorMessage(e)),
            })
          }
        />
      ) : null}

      <ConfirmDialog
        open={moXacNhan}
        title={L.confirmTitle}
        content={<ConfirmSummary records={records} />}
        okText={L.confirm}
        confirmLoading={xacNhan.isPending}
        onCancel={() => setMoXacNhan(false)}
        onConfirm={() => {
          xacNhan.mutate(undefined, {
            // Khong bao noi: trang tu chuyen sang che do da xac nhan, Alert o dau bang da noi dieu do.
            onSuccess: () => setMoXacNhan(false),
            onError: (e) => {
              setMoXacNhan(false);
              setLoi(apiErrorMessage(e));
            },
          });
        }}
      />
    </Flex>
  );
}
