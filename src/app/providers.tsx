import { Suspense, lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider, App as AntdApp } from 'antd';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import type { PropsWithChildren } from 'react';
import { antdTheme } from '@/shared/theme/antdTheme';

dayjs.locale('vi');

/**
 * Bo chuyen kich ban nhan dien chi ton tai o moi truong dev.
 * `import.meta.env.DEV` la hang so luc build, nen o ban production nhanh nay
 * la code chet va bi loai bo — widget khong di vao bundle.
 */
const ScenarioSwitch = import.meta.env.DEV
  ? lazy(() =>
      import('@/mocks/components/RecognitionScenarioSwitch').then((m) => ({
        default: m.RecognitionScenarioSwitch,
      })),
    )
  : null;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

export function Providers({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider locale={viVN} theme={antdTheme}>
        <AntdApp>
          {children}
          {ScenarioSwitch ? (
            <Suspense fallback={null}>
              <ScenarioSwitch />
            </Suspense>
          ) : null}
        </AntdApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
