import axios from 'axios';
import { useAuthStore } from '@/shared/stores/authStore';

export const axiosClient = axios.create({
  baseURL: '/api',
  withCredentials: true, // refresh token nằm ở cookie httpOnly
  timeout: 15000,
});

axiosClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

axiosClient.interceptors.response.use(
  (res) => res,
  (error) => {
    // TODO (bước 5): 401 -> gọi /auth/refresh một lần -> thất bại thì clearSession
    if (error.response?.status === 401) {
      useAuthStore.getState().clearSession();
    }
    return Promise.reject(error);
  },
);
