import { Skeleton, Table } from 'antd';
import type { TableProps } from 'antd';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { SPACE } from '@/shared/theme/tokens';

interface DataTableProps<T> extends Omit<TableProps<T>, 'loading' | 'pagination'> {
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  emptyDescription?: string;
  /** Đặt false để tắt phân trang */
  pageSize?: number | false;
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
  dataSource,
  ...rest
}: DataTableProps<T>) {
  if (isError) {
    return <ErrorState onRetry={onRetry} />;
  }

  if (isLoading) {
    return <Skeleton active paragraph={{ rows: 6 }} style={{ padding: SPACE.base }} />;
  }

  return (
    <Table<T>
      size="middle"
      dataSource={dataSource}
      pagination={
        pageSize === false
          ? false
          : {
              pageSize,
              showSizeChanger: true,
              showTotal: (total, range) => `${range[0]}–${range[1]} trên ${total} dòng`,
            }
      }
      locale={{ emptyText: <EmptyState description={emptyDescription} /> }}
      scroll={{ x: 'max-content' }}
      {...rest}
    />
  );
}
