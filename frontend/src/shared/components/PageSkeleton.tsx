import { Skeleton } from 'antd';
import { SPACE } from '@/shared/theme/tokens';

/**
 * Fallback khi tải chunk của trang: dùng Skeleton có padding theo chuẩn AntD / tokens,
 * không để màn trắng (CLAUDE.md mục 4).
 */
export function PageSkeleton() {
  return (
    <div style={{ padding: SPACE.base }}>
      <Skeleton active paragraph={{ rows: 8 }} />
    </div>
  );
}
