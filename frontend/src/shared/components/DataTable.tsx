import { Skeleton, Table } from 'antd';
import type { TableProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';

interface DataTableProps<T> extends Omit<TableProps<T>, 'loading'> {
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  emptyDescription?: string;
  /**
   * Cỡ trang khi phân trang Ở PHÍA TRÌNH DUYỆT (đã có đủ dữ liệu trong tay).
   * Đặt `false` để tắt hẳn phân trang.
   *
   * Khi máy chủ phân trang thì truyền thẳng `pagination` của AntD — nó được ưu
   * tiên hơn `pageSize`, vì chỉ máy chủ mới biết tổng số dòng thật.
   */
  pageSize?: number | false;
  /** Số dòng giả lúc đang tải. */
  skeletonRows?: number;
}

/** Dòng giả lúc đang tải — không mang dữ liệu, chỉ cần một khoá để React phân biệt. */
interface SkeletonRow {
  key: string;
}

/**
 * Khung chờ mang ĐÚNG hình dáng của bảng thật: cùng hàng tiêu đề, cùng số cột,
 * cùng canh lề. Khung chờ dạng đoạn văn chung chung làm bố cục nhảy một nhịp
 * lúc dữ liệu về, vì nó không giữ chỗ theo cột.
 *
 * Cách làm: mượn lại chính `columns` của bảng, chỉ thay phần `render` bằng một
 * thanh xám. Nhờ vậy khung chờ tự đúng với mọi bảng, không phải khai lại.
 */
function tableSkeleton<T extends object>(
  columns: ColumnsType<T> | undefined,
  rows: number,
): { columns: ColumnsType<SkeletonRow>; dataSource: SkeletonRow[] } {
  const skeletonColumns: ColumnsType<SkeletonRow> = (columns ?? []).map((col, index) => ({
    // `title` cua AntD co the la mot ham nhan trang thai sap xep cua kieu T.
    // Ham do gan voi T nen khong mang sang bang gia duoc — bo trong.
    title: typeof col.title === 'function' ? '' : col.title,
    key: col.key ?? index,
    align: col.align,
    width: col.width,
    // Tieu de van sap xep duoc trong luc cho thi vo nghia — tat di.
    sorter: false,
    render: () => <Skeleton.Input active size="small" block />,
  }));

  return {
    columns: skeletonColumns,
    dataSource: Array.from({ length: rows }, (_, i) => ({ key: `dang-tai-${i}` })),
  };
}

/**
 * Bọc Table của AntD, gắn sẵn 4 trạng thái bắt buộc theo CLAUDE.md mục 4:
 * loading (Skeleton) · lỗi (ErrorState + nút thử lại) · rỗng (EmptyState) · có dữ liệu.
 * Không bao giờ để màn hình trắng.
 */
export function DataTable<T extends object>({
  isLoading,
  isError,
  onRetry,
  emptyDescription,
  pageSize = 20,
  skeletonRows = 5,
  dataSource,
  columns,
  pagination,
  ...rest
}: DataTableProps<T>) {
  if (isError) {
    return <ErrorState onRetry={onRetry} />;
  }

  if (isLoading) {
    const khung = tableSkeleton(columns, skeletonRows);
    return (
      <Table<SkeletonRow>
        // `key` khac nhau giua hai nhanh de React MOUNT LAI Table khi co du lieu.
        // Khong co no, React coi day la cung mot Table va chi re-render — ma
        // `defaultSortOrder` chi an mot lan luc mount, nen no bi tieu thu o ban
        // skeleton (noi cac cot deu `sorter: false`) va bang that mat sap xep.
        key="dang-tai"
        size="middle"
        rowKey="key"
        columns={khung.columns}
        dataSource={khung.dataSource}
        pagination={false}
        scroll={{ x: 'max-content' }}
      />
    );
  }

  return (
    <Table<T>
      key="co-du-lieu"
      size="middle"
      columns={columns}
      dataSource={dataSource}
      pagination={
        pagination ??
        (pageSize === false
          ? false
          : {
              pageSize,
              showSizeChanger: true,
              showTotal: (total, range) => `${range[0]}–${range[1]} trên ${total} dòng`,
            })
      }
      locale={{ emptyText: <EmptyState description={emptyDescription} /> }}
      scroll={{ x: 'max-content' }}
      {...rest}
    />
  );
}
