/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 */
import { useMemo, useState } from 'react';
import { Alert, App, Button, Card, Flex, Grid, Tag, Typography } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, DownloadOutlined, FormOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { ReasonModal } from '@/shared/components/ReasonModal';
import type { RegistrationRow } from '@/shared/schemas';
import { FACE_PROFILE_STATUS, FACE_PROFILE_STATUS_LABEL, type FaceProfileStatus } from '@/shared/constants/attendance';
import { FONT, SPACE } from '@/shared/theme/tokens';
import type { EventPermissions } from '@/shared/utils/eventAccess';
import { EVENT_DETAIL_LABEL as L } from '../../constants/labels';
import { useEvent, useRegistrations, useWithdrawContactConsent } from '../../hooks/useEvents';
import { useExportRegistrations } from '../../hooks/useReport';
import { AnswersModal } from './AnswersModal';
import { RegistrationList } from './RegistrationList';

/** Cot don vi: hep hon bang ket qua (220) vi bang nay con cot Email va Nhan email — vua man 1280. */
const ORG_CELL_WIDTH = 180;
const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const gach = <Typography.Text type="secondary">—</Typography.Text>;

const columns: ColumnsType<RegistrationRow> = [
  { title: L.fullName, dataIndex: 'fullName', key: 'name', sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi') },
  // Be rong co dinh -> don vi dai XUONG DONG, khong day cot "Nhan email" ra khoi khung (ra soat 24/11/2026; cung cach reviewColumns).
  { title: L.organization, dataIndex: 'organization', key: 'org', width: ORG_CELL_WIDTH },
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

interface RegistrationTableProps {
  eventId: string;
  isDraft: boolean;
  permissions?: EventPermissions;
}

/** Danh sach dang ky (MH-22). Ho so khuon mat chi hien trang thai. */
export function RegistrationTable({ eventId, isDraft, permissions }: RegistrationTableProps) {
  const { message } = App.useApp();
  const ds = useRegistrations(eventId);
  const withdraw = useWithdrawContactConsent(eventId);
  const [selectedReg, setSelectedReg] = useState<RegistrationRow | null>(null);
  // Cau tra loi bieu mau (docs/09): may chu chi tra cho Truong ban / Nhom Moi khach (BR-84).
  const [xemTraLoi, setXemTraLoi] = useState<RegistrationRow | null>(null);
  const suKien = useEvent(eventId);
  const xuat = useExportRegistrations();
  const coTraLoi = (ds.data ?? []).some((r) => r.formAnswers);
  // `=== false`: lan ve dau useBreakpoint tra {} — khong de may tinh nhay qua dang danh sach roi ve bang.
  // Duoi 1200px (xl) bang 6 cot cuon ngang trong khung: 303px o 768, 247px o 1024 khi co menu trai (do 25/11/2026).
  const manHep = Grid.useBreakpoint().xl === false;

  const effectiveColumns = useMemo(() => {
    let cols = columns;
    if (ds.data && ds.data.length > 0 && ds.data.every((r) => r.email === null)) {
      cols = cols.filter((c) => c.key !== 'email');
    }
    if (coTraLoi) {
      cols = [
        ...cols,
        {
          title: L.colAnswers,
          key: 'answers',
          render: (_, r) =>
            r.formAnswers ? (
              <Button size="small" type="link" icon={<FormOutlined />} style={{ padding: 0 }} onClick={() => setXemTraLoi(r)}>
                {L.viewAnswers}
              </Button>
            ) : (
              gach
            ),
        },
      ];
    }
    if (permissions?.canWithdrawContactConsent) {
      const consentCol: ColumnsType<RegistrationRow>[number] = {
        title: L.colContactConsent,
        key: 'contactConsent',
        render: (_, r) => (
          // Xep doc nhan + nut "Go dong y": dat canh nhau lam cot qua rong, bang bi cat o man 1280 (ra soat 24/11/2026).
          <Flex vertical align="flex-start" gap={SPACE.xs}>
            {r.contactConsent ? (
              <>
                <Tag color="success" icon={<CheckCircleOutlined />}>
                  {L.consentYes}
                </Tag>
                <Button
                  type="link"
                  danger
                  size="small"
                  style={{ padding: 0 }}
                  onClick={() => setSelectedReg(r)}
                >
                  {L.actionWithdrawConsent}
                </Button>
              </>
            ) : (
              <Tag icon={<CloseCircleOutlined />}>
                {L.consentNo}
              </Tag>
            )}
          </Flex>
        ),
      };
      return [...cols, consentCol];
    }
    return cols;
  }, [ds.data, coTraLoi, permissions?.canWithdrawContactConsent]);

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
            description={choXacMinh.map((r) => r.fullName).join(', ')}
          />
        ) : null}
        {manHep && ds.data ? (
          <RegistrationList
            rows={ds.data}
            onWithdrawConsent={permissions?.canWithdrawContactConsent ? setSelectedReg : undefined}
          />
        ) : (
          <DataTable<RegistrationRow> rowKey="id" columns={effectiveColumns} dataSource={ds.data} isLoading={ds.isPending} pageSize={20} />
        )}
      </Flex>
    );
  }

  return (
    <Card
      size="small"
      title={L.regTitle}
      extra={
        // BR-85: file co email + cau tra loi -> chi nguoi vua thay email (Truong ban, Nhom Moi khach).
        permissions?.canExportWithEmail && ds.data && ds.data.length > 0 ? (
          <Button
            size="small"
            icon={<DownloadOutlined />}
            loading={xuat.isPending}
            onClick={() =>
              xuat.mutate(
                { eventId, fileName: `dang-ky-${suKien.data?.code ?? eventId}.csv` },
                { onError: (e) => message.error(apiErrorMessage(e, L.exportRegistrationsFailed)) },
              )
            }
          >
            {L.exportRegistrations}
          </Button>
        ) : null
      }
    >
      {than}
      <AnswersModal row={xemTraLoi} cfg={suKien.data?.registrationForm ?? null} onClose={() => setXemTraLoi(null)} />
      <ReasonModal
        open={selectedReg !== null}
        title={L.withdrawConsentModalTitle}
        okText={L.withdrawConsentConfirm}
        danger
        confirmLoading={withdraw.isPending}
        onCancel={() => setSelectedReg(null)}
        onSubmit={({ reason }) => {
          if (!selectedReg) return;
          withdraw.mutate(
            { registrationId: selectedReg.id, reason },
            {
              onSuccess: () => {
                message.success(L.withdrawConsentSuccess);
                setSelectedReg(null);
              },
              onError: (err) => {
                message.error(apiErrorMessage(err));
              },
            },
          );
        }}
      />
    </Card>
  );
}
