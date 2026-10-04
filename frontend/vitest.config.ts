import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

/**
 * Cau hinh rieng cho Vitest, khong nap vite.config.ts —
 * test chi kiem ham logic (CLAUDE.md muc 2) nen khong can plugin React hay mkcert.
 * Alias phai trung voi vite.config.ts va tsconfig.app.json.
 */
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    /**
     * Tran 5s mac dinh cua Vitest KHONG dung cho du an nay: moi handler mock deu
     * ngu 400-900ms co y (de con thay Skeleton), nen mot test goi 7 endpoint tuan tu la
     * 2,8s den 6,3s — nam vat qua vach 5s va do NGAU NHIEN.
     * Dat 30s de do tre gia khong con la nguon gay do, con viec bat "treo vinh vien"
     * thi cac test co nhu cau tu dung dong ho rieng (xem authRefresh.test.ts).
     */
    testTimeout: 30_000,
  },
});
