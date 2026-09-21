/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 */
import { useState } from 'react';
import { App, Button, Input, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { invalidateScoped, useScopedMutation } from '@/shared/api/scopedQuery';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import type { ClassSection, CreateClassSectionRequest } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { adminKeys } from '../api/queryKeys';
import { createClassSection, updateClassSection } from '../api/classSectionApi';
import { ClassSectionFormModal } from '../components/ClassSectionFormModal';
import { CLASS_SECTION_ADMIN_LABEL as L } from '../constants/labels';
import { useClassSections } from '../hooks/useClassSections';

const mono = (v: string | number) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>
);

const TRANG_DAU = 1;
const CO_TRANG = 20;

export function ClassSectionAdminPage() {
  const { message } = App.useApp();

  const [page, setPage] = useState(TRANG_DAU);
  const [search, setSearch] = useState('');
  const [moForm, setMoForm] = useState(false);
  const [dangSua, setDangSua] = useState<ClassSection | null>(null);

  const truyVan = { page, pageSize: CO_TRANG, search };
  const { data, isPending, isError, refetch } = useClassSections(truyVan);

  const luu = useScopedMutation<ClassSection, unknown, CreateClassSectionRequest>({
    mutationFn: (values) =>
      dangSua ? updateClassSection(dangSua.id, values) : createClassSection(values),
    onSuccess: async () => {
      message.success(dangSua ? L.updateSuccess : L.createSuccess);
      setMoForm(false);
      setDangSua(null);
      // Lam moi dung nhanh danh sach, khong goi invalidateQueries() trong.
      await invalidateScoped(adminKeys.classSections(truyVan));
    },
  });

  const moThem = () => {
    setDangSua(null);
    luu.reset();
    setMoForm(true);
  };

  const moSua = (row: ClassSection) => {
    setDangSua(row);
    luu.reset();
    setMoForm(true);
  };

  const columns: ColumnsType<ClassSection> = [
    { title: L.code, dataIndex: 'code', key: 'code', render: (v: string) => mono(v) },
    { title: L.name, dataIndex: 'name', key: 'name' },
    {
      title: L.lecturer,
      dataIndex: 'lecturerName',
      key: 'lecturerName',
      render: (ten: string | null) =>
        ten ?? (
          // Chua phan cong khong phai loi — tone trung tinh, kem chu de doc duoc
          // ca khi in den trang (CLAUDE.md muc 11).
          <Tag
            style={{
              color: PALETTE.slate,
              background: PALETTE.slateBg,
              borderColor: PALETTE.slateBorder,
              marginInlineEnd: 0,
            }}
          >
            {L.noLecturer}
          </Tag>
        ),
    },
    {
      title: L.credits,
      dataIndex: 'credits',
      key: 'credits',
      align: 'right',
      render: (v: number) => mono(v),
    },
    {
      title: L.studentCount,
      dataIndex: 'studentCount',
      key: 'studentCount',
      align: 'right',
      render: (v: number) => mono(v),
    },
    {
      title: L.totalPeriods,
      dataIndex: 'totalPeriods',
      key: 'totalPeriods',
      align: 'right',
      render: (v: number) => mono(v),
    },
    {
      title: L.threshold,
      dataIndex: 'absenceThresholdPercent',
      key: 'absenceThresholdPercent',
      align: 'right',
      render: (v: number) => mono(`${v}%`),
    },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, row) => (
        <Button type="link" size="small" onClick={() => moSua(row)}>
          {L.edit}
        </Button>
      ),
    },
  ];

  const header = (
    <PageHeader
      title={L.pageTitle}
      description={L.pageDescription}
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={moThem}>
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

  return (
    <>
      {header}

      <Input.Search
        allowClear
        placeholder={L.searchPlaceholder}
        onSearch={(v) => {
          setSearch(v.trim());
          setPage(TRANG_DAU); // doi tu khoa ma giu trang 3 thi co the roi vao trang rong
        }}
        style={{ maxWidth: 420, marginBottom: SPACE.base }}
      />

      {rong ? (
        <EmptyState description={search ? L.emptySearch : L.empty} />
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

      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        Ngưỡng vắng là tham số cấu hình của từng lớp, chỉ quản trị viên sửa được (BR-09).
      </Typography.Paragraph>

      <ClassSectionFormModal
        open={moForm}
        editing={dangSua}
        submitting={luu.isPending}
        error={luu.error}
        onSubmit={(values) => luu.mutate(values)}
        onCancel={() => {
          setMoForm(false);
          setDangSua(null);
        }}
      />
    </>
  );
}
