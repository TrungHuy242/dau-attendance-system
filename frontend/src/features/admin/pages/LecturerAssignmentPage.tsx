/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 */
import { useState } from 'react';
import { Alert, App, Button, Flex, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { invalidateScoped, useScopedMutation } from '@/shared/api/scopedQuery';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import type { ClassSection } from '@/shared/schemas';
import { FONT, PALETTE, SPACE } from '@/shared/theme/tokens';
import { assignLecturer } from '../api/classSectionApi';
import { adminKeys } from '../api/queryKeys';
import { ASSIGNMENT_LABEL as L } from '../constants/labels';
import { useClassSections } from '../hooks/useClassSections';
import { useLecturers } from '../hooks/useLecturers';

const mono = (v: string | number) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>
);

const TRANG_DAU = 1;
const CO_TRANG = 20;

/** Hai kieu thao tac, phan biet vi mot cai bat buoc chon giang vien, mot cai khong. */
type ThaoTac = { kieu: 'gan' | 'go'; lop: ClassSection };

export function LecturerAssignmentPage() {
  const { message } = App.useApp();

  const [page, setPage] = useState(TRANG_DAU);
  const [thaoTac, setThaoTac] = useState<ThaoTac | null>(null);

  const truyVan = { page, pageSize: CO_TRANG, search: '' };
  const { data, isPending, isError, refetch } = useClassSections(truyVan);
  const lecturers = useLecturers();

  const phanCong = useScopedMutation<ClassSection, unknown, ReasonFormValues>({
    mutationFn: (values) => {
      if (!thaoTac) throw new Error('Không có thao tác nào đang mở');
      // `category` cua ReasonModal chinh la lecturerId khi dang gan; go thi null.
      const lecturerId = thaoTac.kieu === 'gan' ? (values.category ?? null) : null;
      return assignLecturer(thaoTac.lop.id, lecturerId, values.reason);
    },
    onSuccess: async () => {
      message.success(L.assignSuccess);
      setThaoTac(null);
      await invalidateScoped(adminKeys.classSections(truyVan));
    },
    onError: (error) => {
      /**
       * `apiErrorMessage` chu khong `error.message`: AxiosError CUNG la Error,
       * nen `error.message` tra ve chuoi tho "Request failed with status code 409"
       * thay vi cau tieng Viet may chu da gui trong `response.data.message`.
       */
      message.error(apiErrorMessage(error, L.errorTitle));
    },
  });

  const columns: ColumnsType<ClassSection> = [
    { title: 'Mã lớp', dataIndex: 'code', key: 'code', render: (v: string) => mono(v) },
    { title: 'Tên học phần', dataIndex: 'name', key: 'name' },
    {
      title: 'Sĩ số',
      dataIndex: 'studentCount',
      key: 'studentCount',
      align: 'right',
      render: (v: number) => mono(v),
    },
    {
      title: L.lecturerLabel,
      dataIndex: 'lecturerName',
      key: 'lecturerName',
      render: (ten: string | null) =>
        ten ?? (
          <Tag
            style={{
              color: PALETTE.slate,
              background: PALETTE.slateBg,
              borderColor: PALETTE.slateBorder,
              marginInlineEnd: 0,
            }}
          >
            Chưa phân công
          </Tag>
        ),
    },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, row) => (
        <Flex gap={SPACE.xs} justify="flex-end">
          <Button
            type="link"
            size="small"
            onClick={() => {
              phanCong.reset();
              setThaoTac({ kieu: 'gan', lop: row });
            }}
          >
            {row.lecturerId ? L.reassign : L.assign}
          </Button>
          {row.lecturerId ? (
            <Button
              type="link"
              size="small"
              danger
              onClick={() => {
                phanCong.reset();
                setThaoTac({ kieu: 'go', lop: row });
              }}
            >
              {L.unassign}
            </Button>
          ) : null}
        </Flex>
      ),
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
  const danhSachGV = (lecturers.data ?? []).map((gv) => ({ value: gv.id, label: gv.fullName }));

  return (
    <>
      {header}

      {/*
        Khong con giang vien nao thi nut Phan cong van hien nhung modal se rong.
        Bao truoc o day de nguoi dung biet phai tao tai khoan giang vien da, thay
        vi bam vao roi gap mot o chon trong khong.
      */}
      {!lecturers.isPending && danhSachGV.length === 0 ? (
        <Alert
          type="warning"
          showIcon
          message={L.noLecturerAvailable}
          style={{ marginBottom: SPACE.base }}
        />
      ) : null}

      {rong ? (
        <EmptyState description={L.empty} />
      ) : (
        <DataTable<ClassSection>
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
            showTotal: (total, range) => `${range[0]}–${range[1]} trên ${total} lớp`,
          }}
        />
      )}

      {/*
        RBAC danh 📝 cho thao tac nay nen ly do la BAT BUOC — dung lai `ReasonModal`
        dung chung, khong tu dung mot modal rieng.
        Khi gan: `categoryOptions` la danh sach giang vien, bat buoc chon.
        Khi go: khong co `categoryOptions`, chi can ly do.
      */}
      <ReasonModal
        open={thaoTac !== null}
        title={thaoTac?.kieu === 'go' ? L.modalUnassignTitle : L.modalAssignTitle}
        hint={thaoTac?.kieu === 'go' ? L.unassignHint : L.assignHint}
        categoryOptions={thaoTac?.kieu === 'gan' ? danhSachGV : undefined}
        categoryLabel={L.lecturerLabel}
        okText={thaoTac?.kieu === 'go' ? L.unassign : L.assign}
        danger={thaoTac?.kieu === 'go'}
        confirmLoading={phanCong.isPending}
        onSubmit={(values) => phanCong.mutate(values)}
        onCancel={() => setThaoTac(null)}
      />
    </>
  );
}
