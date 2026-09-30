import { Suspense, lazy } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider, App as AntdApp } from 'antd';
// Ban ESM: 'antd/locale/vi_VN' la CommonJS (module.exports = require('../lib/...')); qua bo
// gop cua Vite 8, default import nhan NGUYEN doi tuong module -> Pagination khong thay
// locale, roi ve en_US ("20 / page"). Sua 30/09/2026.
import viVN from 'antd/es/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import type { PropsWithChildren } from 'react';
import { queryClient } from '@/shared/api/queryClient';
import { alertConfig, antdTheme } from '@/shared/theme/antdTheme';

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

export function Providers({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider locale={viVN} theme={antdTheme} alert={alertConfig}>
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
