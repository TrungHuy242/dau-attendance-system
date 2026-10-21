import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Providers } from '@/app/providers';
import { router } from '@/app/router';
import { startMockWorker } from '@/mocks/browser';
import { axiosClient } from '@/shared/api/axiosClient';
import { bootstrapSession } from '@/shared/api/authRefresh';
import 'antd/dist/reset.css';
import '@/shared/theme/fonts.css';

async function main() {
  // PHAI await truoc khi render: khong thi request dau tien lot ra mang that
  // truoc luc Service Worker kip kiem soat trang (xem `mocks/browser.ts`).
  await startMockWorker();

  // KHONG await: `isBootstrapping` da la true san, `RequireAuth` hien Spin trong
  // luc cho. Await o day se de trang trang suot thoi gian goi /auth/refresh.
  void bootstrapSession(axiosClient);

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </React.StrictMode>,
  );
}

void main();
