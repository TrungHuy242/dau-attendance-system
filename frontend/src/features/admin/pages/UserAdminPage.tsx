/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 */
import { useState } from 'react';
import { App, Button, Checkbox, Flex, Input, Select, Tag, Tooltip } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { invalidateScoped, useScopedMutation } from '@/shared/api/scopedQuery';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import { ROLE_LABEL, ROLE_PRIORITY } from '@/shared/constants/roles';
import { primaryRole } from '@/shared/utils/roles';
import type { CreateUserRequest, User } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, PALETTE, SPACE } from '@/shared/theme/tokens';
import { adminKeys } from '../api/queryKeys';
import { createUser, lockUser, resetPassword } from '../api/userApi';
import { CreateUserModal } from '../components/CreateUserModal';
import { TemporaryPasswordModal } from '../components/TemporaryPasswordModal';
import { USER_ADMIN_LABEL as L } from '../constants/labels';
import { useUsers } from '../hooks/useUsers';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono }}>{v}</span>;

const TRANG_DAU = 1;
const CO_TRANG = 20;

/** `khoa` gom ca khoa lan mo khoa — cung mot endpoint, khac gia tri `isActive`. */
type ThaoTac = { kieu: 'khoa' | 'reset'; nguoi: User };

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
      return lockUser(thaoTac.nguoi.id, !thaoTac.nguoi.isActive, values.reason);
    },
    onSuccess: async (ketQua) => {
      if (thaoTac?.kieu === 'reset' && typeof ketQua === 'string') {
        // Mat khau tam chi ton tai trong phan hoi nay — dua thang vao modal.
        setMatKhauTam({ password: ketQua, email: thaoTac.nguoi.email });
      } else {
        message.success(L.lockSuccess);
      }
      setThaoTac(null);
      await invalidateScoped(adminKeys.users(truyVan));
    },
    onError: (error) => message.error(apiErrorMessage(error, L.errorTitle)),
  });

  const tao = useScopedMutation<User, unknown, { values: CreateUserRequest; reason: string }>({
    mutationFn: ({ values, reason }) => createUser(values, reason),
    onSuccess: async () => {
      message.success(L.createSuccess);
      setMoTao(false);
      await invalidateScoped(adminKeys.users(truyVan));
    },
    onError: (error) => message.error(apiErrorMessage(error, L.errorTitle)),
  });

  const columns: ColumnsType<User> = [
    {
      title: L.fullName,
      dataIndex: 'fullName',
      key: 'fullName',
      render: (ten: string, row) => (
        <Flex gap={SPACE.xs} align="center">
          <span>{ten}</span>
          {row.id === toi?.id ? (
            <Tag
              style={{
                color: PALETTE.primary,
                background: PALETTE.primaryBg,
                borderColor: PALETTE.primaryBorder,
                marginInlineEnd: 0,
              }}
            >
              {L.selfBadge}
            </Tag>
          ) : null}
        </Flex>
      ),
    },
    { title: L.email, dataIndex: 'email', key: 'email', render: (v: string) => mono(v) },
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
          <Tag
            style={
              row.isActive
                ? {
                    color: PALETTE.success,
                    background: PALETTE.successBg,
                    borderColor: PALETTE.successBorder,
                    marginInlineEnd: 0,
                  }
                : {
                    color: PALETTE.error,
                    background: PALETTE.errorBg,
                    borderColor: PALETTE.errorBorder,
                    marginInlineEnd: 0,
                  }
            }
          >
            {row.isActive ? L.active : L.locked}
          </Tag>
          {row.mustChangePassword ? (
            <Tag
              style={{
                color: PALETTE.warning,
                background: PALETTE.warningBg,
                borderColor: PALETTE.warningBorder,
                marginInlineEnd: 0,
              }}
            >
              {L.tempPassword}
            </Tag>
          ) : null}
        </Flex>
      ),
    },
    {
      title: L.createdAt,
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (v: string) => mono(dayjs(v).format('DD/MM/YYYY')),
    },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, row) => {
        const laToi = row.id === toi?.id;
        return (
          <Flex gap={SPACE.xs} justify="flex-end">
            {/*
              Tooltip giai thich VI SAO nut bi khoa. Nut xam khong loi giai thich
              chi lam nguoi dung bam di bam lai roi tuong he thong hong.
              Day chi la giao dien — server cung tu choi hai thao tac nay.
            */}
            <Tooltip title={laToi ? L.cannotSelfLock : undefined}>
              <Button
                type="link"
                size="small"
                danger={row.isActive}
                disabled={laToi}
                onClick={() => {
                  chay.reset();
                  setThaoTac({ kieu: 'khoa', nguoi: row });
                }}
              >
                {row.isActive ? L.lock : L.unlock}
              </Button>
            </Tooltip>
            <Tooltip title={laToi ? L.cannotSelfReset : undefined}>
              <Button
                type="link"
                size="small"
                disabled={laToi}
                onClick={() => {
                  chay.reset();
                  setThaoTac({ kieu: 'reset', nguoi: row });
                }}
              >
                {L.reset}
              </Button>
            </Tooltip>
          </Flex>
        );
      },
    },
  ];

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
  const dangKhoa = thaoTac?.kieu === 'khoa';
  const dangMoKhoa = dangKhoa && thaoTac.nguoi.isActive === false;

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
          Sau moi dot import, moi tai khoan chua doi mat khau la mot cua so rui
          ro con mo — mat khau ban dau bang MSSV (SEC-02). Bo loc nay de Admin
          nhin thay danh sach do trong mot lan bam.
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
        title={
          thaoTac?.kieu === 'reset'
            ? L.modalResetTitle
            : dangMoKhoa
              ? L.modalUnlockTitle
              : L.modalLockTitle
        }
        hint={
          thaoTac?.kieu === 'reset' ? L.resetHint : dangMoKhoa ? L.unlockHint : L.lockHint
        }
        okText={thaoTac?.kieu === 'reset' ? L.reset : dangMoKhoa ? L.unlock : L.lock}
        danger={dangKhoa && !dangMoKhoa}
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
