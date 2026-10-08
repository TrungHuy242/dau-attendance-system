import { Alert, Card, Flex, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import type { RegistrationRow } from '@/shared/schemas';
import { FACE_PROFILE_STATUS, FACE_PROFILE_STATUS_LABEL, type FaceProfileStatus } from '@/shared/constants/attendance';
import { FONT, SPACE } from '@/shared/theme/tokens';
import { EVENT_DETAIL_LABEL as L } from '../../constants/labels';
import { useRegistrations } from '../../hooks/useEvents';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const gach = <Typography.Text type="secondary">—</Typography.Text>;

const columns: ColumnsType<RegistrationRow> = [
  { title: L.fullName, dataIndex: 'fullName', key: 'name', sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi') },
  { title: L.organization, dataIndex: 'organization', key: 'org' },
  // Khach ngoai truong khong co MSSV.
  { title: L.studentCode, dataIndex: 'studentCode', key: 'code', render: (v: string | null) => (v ? mono(v) : gach) },
  { title: L.email, dataIndex: 'email', key: 'email' },
  {
    title: L.registeredAt,
    dataIndex: 'registeredAt',
    key: 'at',
    sorter: (a, b) => Date.parse(a.registeredAt) - Date.parse(b.registeredAt),
    defaultSortOrder: 'ascend',
    render: (v: string) => mono(dayjs(v).format('HH:mm DD/MM')),
  },
  // BR-27 — chi trang thai, khong anh, khong dac trung.
  {
    title: L.face,
    key: 'face',
    filters: (Object.keys(FACE_PROFILE_STATUS_LABEL) as FaceProfileStatus[])
      .filter((k) => k !== FACE_PROFILE_STATUS.REPLACED)
      .map((k) => ({ text: FACE_PROFILE_STATUS_LABEL[k], value: k })),
    onFilter: (v, r) => r.faceProfileStatus === v,
    render: (_, r) => <FaceProfileStatusTag status={r.faceProfileStatus} />,
  },
];

/** Danh sach dang ky (MH-22). Ho so khuon mat chi hien trang thai. */
export function RegistrationTable({ eventId, isDraft }: { eventId: string; isDraft: boolean }) {
  const ds = useRegistrations(eventId);

  let than;
  if (ds.isError) {
    than = <ErrorState title={L.regError} description={apiErrorMessage(ds.error, L.errorDescription)} onRetry={() => void ds.refetch()} />;
  } else if (ds.data && ds.data.length === 0) {
    than = <EmptyState description={isDraft ? L.regEmptyDraft : L.regEmpty} />;
  } else {
    const choXacMinh = (ds.data ?? []).filter((r) => r.faceProfileStatus === FACE_PROFILE_STATUS.PENDING_VERIFICATION);
    than = (
      <Flex vertical gap={SPACE.sm}>
        {choXacMinh.length > 0 ? (
          <Alert
            type="warning"
            showIcon
            message={L.pendingVerifyTitle(choXacMinh.length)}
            description={`${L.pendingVerifyDesc} ${choXacMinh.map((r) => r.fullName).join(', ')}.`}
          />
        ) : null}
        <DataTable<RegistrationRow> rowKey="id" columns={columns} dataSource={ds.data} isLoading={ds.isPending} pageSize={20} />
      </Flex>
    );
  }

  return (
    <Card size="small" title={L.regTitle} extra={<Typography.Text type="secondary">{L.regHint}</Typography.Text>}>
      {than}
    </Card>
  );
}
