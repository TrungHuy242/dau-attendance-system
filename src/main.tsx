import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Providers } from '@/app/providers';
import { router } from '@/app/router';
import { startMockWorker } from '@/mocks/browser';
import { useAuthStore } from '@/shared/stores/authStore';
import 'antd/dist/reset.css';

async function main() {
  // PHAI await truoc khi render: khong thi request dau tien lot ra mang that
  // truoc luc Service Worker kip kiem soat trang (STEP5 muc 8).
  await startMockWorker();

  // TODO(dot-4): thay bang goi /auth/refresh khi hadSession() === true.
  // Ve tam: thoat Spin vo dieu kien, F5 se ve /login trong giai doan nay.
  useAuthStore.getState().setBootstrapped();

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </React.StrictMode>,
  );
}

void main();
