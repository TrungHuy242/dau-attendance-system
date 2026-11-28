import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import mkcert from 'vite-plugin-mkcert';
import path from 'node:path';

// Mac dinh backend o :8000. Doi bang bien moi truong API_PROXY_TARGET khi can chay mot backend khac song song
// (vd. kiem tren CSDL test o :8001 ma khong dung toi backend dev dang chay).
const API_TARGET = process.env.API_PROXY_TARGET ?? 'http://localhost:8000';

export default defineConfig({
  plugins: [react(), mkcert()],
  server: {
    port: 5173,
    proxy: {
      // xfwd: gui kem X-Forwarded-For de backend biet IP that cua dien thoai — gioi han so yeu cau gui ma
      // theo IP (dang ky qua link / QR, docs/05). Thieu no thi moi may deu thanh 127.0.0.1, dung chung mot han muc.
      // ws: luong hinh xem truc tiep tu tram dien thoai qua WebSocket (/api/ws/..., docs/09 muc 3.6).
      '/api': { target: API_TARGET, changeOrigin: true, secure: false, xfwd: true, ws: true },
    },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
    dedupe: ['react', 'react-dom'],
  },
  // Vite 8 (Rolldown) dung lai bo dem thu vien thi dong goi React thanh HAI ban (deps/react.js rieng + chunk dung chung
  // cho antd / react-dom / TanStack) -> trang trang "Invalid hook call". Khai React san o day thi chi con mot ban.
  // Phat hien 23/11/2026, lap lai 100% voi cau hinh cu; xoa node_modules/.vite khong het.
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
});
