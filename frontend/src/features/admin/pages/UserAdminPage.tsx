/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-11 — Tai khoan (UC-19): tao ho, khoa / mo khoa, cap lai mat khau, CAP / THU quyen Nguoi
 * quan ly su kien (BR-01). Moi thao tac bat buoc ly do va ghi nhat ky.
 */
import { useState } from 'react';
import { App, Button, Checkbox, Flex, Input, Select } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { invalidateScoped, useScopedMutation } from '@/shared/api/scopedQuery';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import { ROLE, ROLE_LABEL, ROLE_PRIORITY } from '@/shared/constants/roles';
import { hasRole } from '@/shared/utils/roles';
import type { CreateUserRequest, User } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { SPACE } from '@/shared/theme/tokens';
import { adminKeys } from '../api/queryKeys';
import { createUser, lockUser, resetPassword, setOrganizer, type CreatedUser } from '../api/userApi';
import { CreateUserModal } from '../components/CreateUserModal';
import { TemporaryPasswordModal } from '../components/TemporaryPasswordModal';
import { userColumns, type UserAction } from '../components/userColumns';
import { USER_ADMIN_LABEL as L } from '../constants/labels';
import { useUsers } from '../hooks/useUsers';

const TRANG_DAU = 1;
const CO_TRANG = 20;

/**
 * `khoa` gom ca khoa lan mo khoa — cung mot endpoint, khac gia tri `isActive`.
 * `quyen` gom ca cap lan thu quyen Nguoi quan ly — theo vai tro hien tai cua nguoi do.
 */
type ThaoTac = { kieu: UserAction; nguoi: User };

export function UserAdminPage() {
  const { message } = App.useApp();
  const toi = useAuthStore((s) => s.user);

  const [page, setPage] = useState(TRANG_DAU);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<string | undefined>();
  const [chuaDoiMatKhau, setChuaDoiMatKhau] = useState(false);
  const [thaoTac, setThaoTac] = useState<ThaoTac | null>(null);
  const [matKhauTam, setMatKhauTam] = useState<{ password: string; email: string } | null>(null);
  const [moTao, setMoTao] = useState(false);

  const truyVan = { page, pageSize: CO_TRANG, search, role, mustChangePassword: chuaDoiMatKhau };
  const { data, isPending, isError, refetch } = useUsers(truyVan);

  const chay = useScopedMutation<User | string, unknown, ReasonFormValues>({
    mutationFn: async (values) => {
      if (!thaoTac) throw new Error('Không có thao tác nào đang mở');
      if (thaoTac.kieu === 'reset') {
        return resetPassword(thaoTac.nguoi.id, values.reason);
      }
      if (thaoTac.kieu === 'quyen') {
        return setOrganizer(thaoTac.nguoi.id, !hasRole(thaoTac.nguoi, ROLE.ORGANIZER), values.reason);
      }
      return lockUser(thaoTac.nguoi.id, !thaoTac.nguoi.isActive, values.reason);
    },
    onSuccess: async (ketQua) => {
      if (thaoTac?.kieu === 'reset' && typeof ketQua === 'string') {
        // Mat khau tam chi ton tai trong phan hoi nay — dua thang vao modal.
        setMatKhauTam({ password: ketQua, email: thaoTac.nguoi.email });
      } else {
        message.success(thaoTac?.kieu === 'quyen' ? L.organizerChanged : L.lockSuccess);
      }
      setThaoTac(null);
      await invalidateScoped(adminKeys.users(truyVan));
    },
    onError: (error) => message.error(apiErrorMessage(error, L.errorTitle)),
  });

  const tao = useScopedMutation<CreatedUser, unknown, { values: CreateUserRequest; reason: string }>({
    mutationFn: ({ values, reason }) => createUser(values, reason),
    onSuccess: async (ketQua) => {
      message.success(L.createSuccess);
      setMoTao(false);
      // Mat khau tam chi tra ve MOT LAN: hien ngay, dung chung hop thoai voi "Cap lai mat khau".
      setMatKhauTam({ password: ketQua.temporaryPassword, email: ketQua.user.email });
      await invalidateScoped(adminKeys.users(truyVan));
    },
    onError: (error) => message.error(apiErrorMessage(error, L.errorTitle)),
  });

  const columns = userColumns(toi?.id, (kieu, nguoi) => {
    chay.reset();
    setThaoTac({ kieu, nguoi });
  });

  const header = (
    <PageHeader
      title={L.pageTitle}
      description={L.pageDescription}
      extra={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            tao.reset();
            setMoTao(true);
          }}
        >
          {L.create}
        </Button>
      }
    />
  );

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
  const hop = noiDungHop(thaoTac);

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
          style={{ maxWidth: 360 }}
        />
        <Select
          allowClear
          placeholder={L.allRoles}
          style={{ minWidth: 180 }}
          value={role}
          onChange={(v) => {
            setRole(v);
            setPage(TRANG_DAU);
          }}
          options={ROLE_PRIORITY.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
        />
        {/*
          Tai khoan Admin tao ho hoac vua cap lai mat khau ma chua doi mat khau la
          mot cua so rui ro con mo (SEC-03). Bo loc nay de Admin nhin thay danh
          sach do trong mot lan bam.
        */}
        <Checkbox
          checked={chuaDoiMatKhau}
          onChange={(e) => {
            setChuaDoiMatKhau(e.target.checked);
            setPage(TRANG_DAU);
          }}
          style={{ alignSelf: 'center' }}
        >
          {L.onlyMustChange}
        </Checkbox>
      </Flex>

      {rong ? (
        <EmptyState description={search || role || chuaDoiMatKhau ? L.emptySearch : L.empty} />
      ) : (
        <DataTable<User>
          rowKey="id"
          columns={columns}
          dataSource={data?.items}
          isLoading={isPending}
          pagination={{
            current: data?.page ?? TRANG_DAU,
            pageSize: data?.pageSize ?? CO_TRANG,
            total: data?.total ?? 0,
            onChange: setPage,
            showSizeChanger: false,
            showTotal: (total, range) => `${range[0]}–${range[1]} trên ${total} tài khoản`,
          }}
        />
      )}

      <ReasonModal
        open={thaoTac !== null}
        title={hop.title}
        hint={hop.hint}
        okText={hop.ok}
        danger={hop.danger}
        confirmLoading={chay.isPending}
        onSubmit={(values) => chay.mutate(values)}
        onCancel={() => setThaoTac(null)}
      />

      <CreateUserModal
        open={moTao}
        submitting={tao.isPending}
        fieldErrors={apiFieldErrors(tao.error)}
        onSubmit={(values, reason) => tao.mutate({ values, reason })}
        onCancel={() => setMoTao(false)}
      />

      <TemporaryPasswordModal
        password={matKhauTam?.password ?? null}
        email={matKhauTam?.email ?? null}
        onClose={() => setMatKhauTam(null)}
      />
    </>
  );
}

/** Noi dung hop ly do theo thao tac dang mo. */
function noiDungHop(t: ThaoTac | null): { title: string; hint: string; ok: string; danger: boolean } {
  if (!t) return { title: '', hint: '', ok: '', danger: false };
  if (t.kieu === 'reset') return { title: L.modalResetTitle, hint: L.resetHint, ok: L.reset, danger: false };
  if (t.kieu === 'quyen') {
    const thu = hasRole(t.nguoi, ROLE.ORGANIZER);
    return thu
      ? { title: L.modalRevokeTitle(t.nguoi.fullName), hint: L.revokeHint, ok: L.revokeOrganizer, danger: true }
      : { title: L.modalGrantTitle(t.nguoi.fullName), hint: L.grantHint, ok: L.grantOrganizer, danger: false };
  }
  return t.nguoi.isActive
    ? { title: L.modalLockTitle, hint: L.lockHint, ok: L.lock, danger: true }
    : { title: L.modalUnlockTitle, hint: L.unlockHint, ok: L.unlock, danger: false };
}
