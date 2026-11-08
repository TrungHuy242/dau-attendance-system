/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-11 — Tai khoan (UC-19): tao le, nhap danh sach CSV (docs/06), khoa / mo khoa, cap lai mat khau, CAP / THU quyen Nguoi
 * quan ly su kien (BR-01). Moi thao tac bat buoc ly do va ghi nhat ky.
 */
import { useState } from 'react';
import { App, Button, Checkbox, Flex, Input, Select } from 'antd';
import { PlusOutlined, UploadOutlined } from '@ant-design/icons';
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
import { ImportUsersModal } from '../components/ImportUsersModal';
import { TemporaryPasswordModal } from '../components/TemporaryPasswordModal';
import { userColumns } from '../components/userColumns';
import { USER_ADMIN_LABEL as L } from '../constants/labels';
import { useUsers } from '../hooks/useUsers';
import { noiDungHop, type ThaoTac } from '../utils/userActions';

const TRANG_DAU = 1;
const CO_TRANG = 20;
/** O tim kiem va bo loc vai tro: du rong cho cau goi y, khong keo het hang. */
const TIM_MAX_WIDTH = 360;
const LOC_MIN_WIDTH = 180;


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
  const [moNhap, setMoNhap] = useState(false);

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
        // BR-46: ve MSSV thi khong phai bi mat, khong can hop "chi hien mot lan".
        if (ketQua === thaoTac.nguoi.studentCode) message.success(L.resetToStudentCode(ketQua));
        // Mat khau tam chi ton tai trong phan hoi nay — dua thang vao modal.
        else setMatKhauTam({ password: ketQua, email: thaoTac.nguoi.email });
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
      setMoTao(false);
      const mssv = ketQua.user.studentCode;
      if (mssv && ketQua.temporaryPassword === mssv) {
        // BR-46: mat khau ban dau la MSSV — khong phai bi mat, khong can hop "chi hien mot lan".
        message.success(L.createdWithStudentCode(mssv));
      } else {
        message.success(L.createSuccess);
        // Mat khau tam chi tra ve MOT LAN: hien ngay, dung chung hop thoai voi "Cap lai mat khau".
        setMatKhauTam({ password: ketQua.temporaryPassword, email: ketQua.user.email });
      }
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
      extra={
        <Flex gap={SPACE.sm} wrap>
          <Button icon={<UploadOutlined />} onClick={() => setMoNhap(true)}>
            {L.importButton}
          </Button>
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
        </Flex>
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
          style={{ maxWidth: TIM_MAX_WIDTH }}
        />
        <Select
          allowClear
          placeholder={L.allRoles}
          style={{ minWidth: LOC_MIN_WIDTH }}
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

      {/* Chi gan khi mo: tao xong dong lai thi form mat trang thai, lan sau khong con du lieu nguoi truoc. */}
      {moTao ? (
        <CreateUserModal
          open
          submitting={tao.isPending}
          fieldErrors={apiFieldErrors(tao.error)}
          onSubmit={(values, reason) => tao.mutate({ values, reason })}
          onCancel={() => setMoTao(false)}
        />
      ) : null}

      <ImportUsersModal
        open={moNhap}
        onClose={() => setMoNhap(false)}
        onDone={() => void invalidateScoped(adminKeys.users(truyVan))}
      />

      <TemporaryPasswordModal
        password={matKhauTam?.password ?? null}
        email={matKhauTam?.email ?? null}
        onClose={() => setMatKhauTam(null)}
      />
    </>
  );
}
