/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-13 — Ho so khuon mat. BR-27: man hinh nay CHI hien trang thai.
 * KHONG cot anh, KHONG nut xem anh, KHONG duong dan anh. Kieu du lieu
 * `FaceProfile` cung khong co truong nao nhu vay, nen dieu do duoc bao ve o
 * tang kieu chu khong chi bang thoa thuan.
 */
import { useState } from 'react';
import { App, Flex, Input, Select, Typography } from 'antd';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { invalidateScoped, useScopedMutation } from '@/shared/api/scopedQuery';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import { FACE_PROFILE_STATUS, FACE_PROFILE_STATUS_LABEL } from '@/shared/constants/attendance';
import type { FaceProfile } from '@/shared/schemas';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { disableFaceProfile, deleteFaceProfile } from '../api/faceProfileApi';
import { adminKeys } from '../api/queryKeys';
import { DeleteFaceProfileModal } from '../components/DeleteFaceProfileModal';
import { faceProfileColumns } from '../components/faceProfileColumns';
import { FACE_PROFILE_ADMIN_LABEL as L } from '../constants/labels';
import { useFaceProfiles } from '../hooks/useFaceProfiles';

const TRANG_DAU = 1;
const CO_TRANG = 20;
const TIM_WIDTH = 320;
const LOC_WIDTH = 200;

export function FaceProfileAdminPage() {
  const { message } = App.useApp();

  const [page, setPage] = useState(TRANG_DAU);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string | undefined>();
  const [dangVoHieu, setDangVoHieu] = useState<FaceProfile | null>(null);
  const [dangXoa, setDangXoa] = useState<FaceProfile | null>(null);

  const truyVan = { page, pageSize: CO_TRANG, search, status };
  const { data, isPending, isError, refetch } = useFaceProfiles(truyVan);

  const lamMoi = () => invalidateScoped(adminKeys.faceProfiles(truyVan));

  const voHieu = useScopedMutation<FaceProfile, unknown, ReasonFormValues>({
    mutationFn: (values) => {
      if (!dangVoHieu) throw new Error('Không có hồ sơ nào đang mở');
      return disableFaceProfile(dangVoHieu.userId, values.reason);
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
      return deleteFaceProfile(dangXoa.userId, reason);
    },
    onSuccess: async () => {
      message.success(L.deleteSuccess);
      setDangXoa(null);
      await lamMoi();
    },
    onError: (error) => message.error(apiErrorMessage(error, L.errorTitle)),
  });

  const columns = faceProfileColumns({
    onDisable: (row) => {
      voHieu.reset();
      setDangVoHieu(row);
    },
    onDelete: (row) => {
      xoa.reset();
      setDangXoa(row);
    },
  });

  const header = <PageHeader title={L.pageTitle} description={L.pageDescription} />;

  if (isError) {
    return (
      <>
        {header}
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void refetch()} />
      </>
    );
  }

  const rong = data && data.items.length === 0;
  const coLoc = Boolean(search || status);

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
          style={{ maxWidth: TIM_WIDTH }}
        />
        <Select
          allowClear
          placeholder={L.allStatuses}
          style={{ minWidth: LOC_WIDTH }}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(TRANG_DAU);
          }}
          options={Object.values(FACE_PROFILE_STATUS).map((s) => ({ value: s, label: FACE_PROFILE_STATUS_LABEL[s] }))}
        />
      </Flex>

      {rong ? (
        <EmptyState description={coLoc ? L.emptyFilter : L.empty} />
      ) : (
        <DataTable<FaceProfile>
          rowKey="userId"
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
      <Typography.Paragraph type="secondary" style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}>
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
        key={dangXoa?.userId ?? 'dong'}
        target={dangXoa}
        submitting={xoa.isPending}
        onSubmit={(reason) => xoa.mutate(reason)}
        onCancel={() => setDangXoa(null)}
      />
    </>
  );
}
