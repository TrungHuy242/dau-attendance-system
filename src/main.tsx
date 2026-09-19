import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Providers } from '@/app/providers';
import { router } from '@/app/router';
import { useAuthStore } from '@/shared/stores/authStore';
import 'antd/dist/reset.css';

// TODO(buoc-5): thay bang goi /auth/refresh
// Ve tam: thoat Spin vo dieu kien. He qua: F5 se ve /login trong giai doan mock.
useAuthStore.getState().setBootstrapped();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </React.StrictMode>,
);
