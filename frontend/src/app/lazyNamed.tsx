import { lazy, Suspense, type ComponentType } from 'react';
import { PageSkeleton } from '@/shared/components/PageSkeleton';

/**
 * Bọc `React.lazy` cho trang export theo tên (named export), kèm `Suspense` với fallback là
 * Skeleton: đang tải chunk của trang thì không để màn trắng (CLAUDE.md mục 4).
 *
 * `ten` phải là một khóa có thật của module và giá trị của khóa đó phải là component: gõ sai tên
 * trang là lỗi ngay lúc biên dịch, không đợi tới khi người dùng mở đúng trang đó mới vỡ.
 */
export function lazyNamed<M extends Record<K, ComponentType>, K extends keyof M>(loader: () => Promise<M>, ten: K) {
  // Trang không nhận props (route render `<Trang />`), nên kiểu đích là ComponentType không props.
  const Trang = lazy<ComponentType>(async () => ({ default: (await loader())[ten] }));

  return function TrangLazy() {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <Trang />
      </Suspense>
    );
  };
}
