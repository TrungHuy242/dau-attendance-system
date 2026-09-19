import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import mkcert from 'vite-plugin-mkcert';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), mkcert()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true, secure: false },
    },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
});
