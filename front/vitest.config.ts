import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  // vite.config.ts와 같은 alias를 반드시 여기에도 둔다. 이 파일은 vite.config.ts를
  // 상속하지 않으므로, 빠져 있으면 "@/..."를 import하는 테스트가 전부
  // "Failed to resolve import" 로 죽는다 (파일 자체는 멀쩡한데 테스트만 실패).
  resolve: {
    alias: {
      '@': path.resolve(dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: true,
  },
});
