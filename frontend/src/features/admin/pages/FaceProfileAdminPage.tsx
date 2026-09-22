/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * BR-13 / file 01 muc 4.2 — man hinh nay CHI hien trang thai.
 * KHONG cot anh, KHONG nut xem anh, KHONG duong dan anh. Kieu du lieu
 * `FaceProfile` cung khong co truong nao nhu vay, nen dieu do duoc bao ve o
 * tang kieu chu khong chi bang thoa thuan.
 */
import { useState } from 'react';
import { App, Button, Flex, Input, Select, Tag, Typography } from 'antd';
import { CheckCircleOutlined, StopOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { invalidateScoped, useScopedMutation } from '@/shared/api/scopedQuery';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import type { FaceProfile } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { disableFaceProfile, deleteFaceProfile } from '../api/faceProfileApi';
import { adminKeys } from '../api/queryKeys';
import { DeleteFaceProfileModal } from '../components/DeleteFaceProfileModal';
import { FACE_PROFILE_ADMIN_LABEL as L } from '../constants/labels';
import { useClassSections } from '../hooks/useClassSections';
import { useFaceProfiles } from '../hooks/useFaceProfiles';

const mono = (v: string | number) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>
);

const TRANG_DAU = 1;
const CO_TRANG = 20;

/** Nhan tieng Viet cua tung trang thai, khai mot lan de bo loc va bang dung chung. */
const NHAN_TRANG_THAI: Record<string, string> = {
  NOT_ENROLLED: 'Chưa đăng ký',
  PENDING: 'Chờ xác nhận',
  ACTIVE: 'Hợp lệ',
  DISABLED: 'Đã vô hiệu hóa',
  REPLACED: 'Đã thay thế',
};

export function FaceProfileAdminPage() {
  const { message } = App.useApp();

  const [page, setPage] = useState(TRANG_DAU);
  const [search, setSearch] = useState('');
  const [classSectionId, setClassSectionId] = useState<string | undefined>();
  const [status, setStatus] = useState<string | undefined>();
  const [dangVoHieu, setDangVoHieu] = useState<FaceProfile | null>(null);
  const [dangXoa, setDangXoa] = useState<FaceProfile | null>(null);

  const truyVan = { page, pageSize: CO_TRANG, search, classSectionId, status };
  const { data, isPending, isError, refetch } = useFaceProfiles(truyVan);
  const lop = useClassSections({ page: 1, pageSize: 200, search: '' });

  const lamMoi = () => invalidateScoped(adminKeys.faceProfiles(truyVan));

  const voHieu = useScopedMutation<FaceProfile, unknown, ReasonFormValues>({
    mutationFn: (values) => {
      if (!dangVoHieu) throw new Error('Không có hồ sơ nào đang mở');
      return disableFaceProfile(dangVoHieu.studentId, values.reason);
    },
    onSuccess: async () => {
      message.success(L.disableSuccess);
      setDangVoHieu(null);
      await lamMoi();
    },
    onError: (error) => message.error(apiErrorMessage(error, L.errorTitle)),
  });

  const xoa = useScopedMutation<FaceProfile, unknown, string>({
    mutationFn: (reason) => {
      if (!dangXoa) throw new Error('Không có hồ sơ nào đang mở');
      return deleteFaceProfile(dangXoa.studentId, reason);
    },
    onSuccess: async () => {
      message.success(L.deleteSuccess);
      setDangXoa(null);
      await lamMoi();
    },
    onError: (error) => message.error(apiErrorMessage(error, L.errorTitle)),
  });

  const columns: ColumnsType<FaceProfile> = [
    {
      title: L.studentCode,
      dataIndex: 'studentCode',
      key: 'studentCode',
      render: (v: string) => mono(v),
    },
    { title: L.fullName, dataIndex: 'fullName', key: 'fullName' },
    {
      title: L.status,
      dataIndex: 'status',
      key: 'status',
      render: (s: FaceProfile['status']) => <FaceProfileStatusTag status={s} />,
    },
    {
      title: L.consent,
      dataIndex: 'hasConsent',
      key: 'hasConsent',
      render: (co: boolean) => (
        // BR-11: chua dong y thi khong duoc ACTIVE. Cot nay de Admin nhin thay
        // ngay ho so nao dang thieu can cu phap ly. Kem icon + chu, khong chi mau.
        <Tag
          icon={co ? <CheckCircleOutlined /> : <StopOutlined />}
          style={{
            color: co ? PALETTE.success : PALETTE.slate,
            background: co ? PALETTE.successBg : PALETTE.slateBg,
            borderColor: co ? PALETTE.successBorder : PALETTE.slateBorder,
            marginInlineEnd: 0,
          }}
        >
          {co ? L.hasConsent : L.noConsent}
        </Tag>
      ),
    },
    {
      title: L.version,
      dataIndex: 'version',
      key: 'version',
      align: 'right',
      render: (v: number) => mono(v),
    },
    {
      title: L.verifiedBy,
      dataIndex: 'verifiedByName',
      key: 'verifiedByName',
      render: (ten: string | null) => ten ?? <Typography.Text type="secondary">{L.notVerified}</Typography.Text>,
    },
    {
      title: L.updatedAt,
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      render: (v: string | null) => (v ? mono(dayjs(v).format('DD/MM/YYYY HH:mm')) : '—'),
    },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, row) => {
        // Chua dang ky thi khong con gi de vo hieu hoa hay xoa.
        const coDuLieu = row.status !== FACE_PROFILE_STATUS.NOT_ENROLLED;
        return (
          <Flex gap={SPACE.xs} justify="flex-end">
            <Button
              type="link"
              size="small"
              disabled={!coDuLieu || row.status === FACE_PROFILE_STATUS.DISABLED}
              onClick={() => {
                voHieu.reset();
                setDangVoHieu(row);
              }}
            >
              {L.disable}
            </Button>
            <Button
              type="link"
              size="small"
              danger
              disabled={!coDuLieu}
              onClick={() => {
                xoa.reset();
                setDangXoa(row);
              }}
            >
              {L.remove}
            </Button>
          </Flex>
        );
      },
    },
  ];

  const header = <PageHeader title={L.pageTitle} description={L.pageDescription} />;

  if (isError) {
    return (
      <>
        {header}
        <ErrorState
          title={L.errorTitle}
          description={L.errorDescription}
          onRetry={() => void refetch()}
        />
      </>
    );
  }

  const rong = data && data.items.length === 0;
  const coLoc = Boolean(search || classSectionId || status);

  return (
    <>
      {header}

      <Flex gap={SPACE.sm} wrap style={{ marginBottom: SPACE.base }}>
        <Input.Search
          allowClear
          placeholder={L.searchPlaceholder}
          onSearch={(v) => {
            setSearch(v.trim());
            setPage(TRANG_DAU);
          }}
          style={{ maxWidth: 320 }}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder={L.allClasses}
          style={{ minWidth: 260 }}
          value={classSectionId}
          onChange={(v) => {
            setClassSectionId(v);
            setPage(TRANG_DAU);
          }}
          options={(lop.data?.items ?? []).map((c) => ({
            value: c.id,
            label: `${c.code} — ${c.name}`,
          }))}
        />
        <Select
          allowClear
          placeholder={L.allStatuses}
          style={{ minWidth: 200 }}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(TRANG_DAU);
          }}
          options={Object.values(FACE_PROFILE_STATUS).map((s) => ({
            value: s,
            label: NHAN_TRANG_THAI[s] ?? s,
          }))}
        />
      </Flex>

      {rong ? (
        <EmptyState description={coLoc ? L.emptyFilter : L.empty} />
      ) : (
        <DataTable<FaceProfile>
          rowKey="studentId"
          columns={columns}
          dataSource={data?.items}
          isLoading={isPending}
          pagination={{
            current: data?.page ?? TRANG_DAU,
            pageSize: data?.pageSize ?? CO_TRANG,
            total: data?.total ?? 0,
            onChange: setPage,
            showSizeChanger: false,
            showTotal: (total, range) => `${range[0]}–${range[1]} trên ${total} hồ sơ`,
          }}
        />
      )}

      {/*
        Noi ro day la thiet ke co chu dich. Nguoi doc bao cao hay nguoi tiep quan
        man hinh nay can biet viec khong co cot anh la mot rang buoc, khong phai
        mot tinh nang con thieu.
      */}
      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        {L.noImageNote}
      </Typography.Paragraph>

      <ReasonModal
        open={dangVoHieu !== null}
        title={L.modalDisableTitle}
        hint={L.disableHint}
        okText={L.disable}
        danger
        confirmLoading={voHieu.isPending}
        onSubmit={(values) => voHieu.mutate(values)}
        onCancel={() => setDangVoHieu(null)}
      />

      <DeleteFaceProfileModal
        key={dangXoa?.studentId ?? 'dong'}
        target={dangXoa}
        submitting={xoa.isPending}
        onSubmit={(reason) => xoa.mutate(reason)}
        onCancel={() => setDangXoa(null)}
      />
    </>
  );
}
