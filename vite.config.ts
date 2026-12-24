import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build works from any folder on a static host.
  base: './',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5180, strictPort: true, watch: { ignored: ['**/.antigo/**', '**/.worktrees/**', '**/.tmp/**', '**/referencias/**'] } },
  preview: { host: '127.0.0.1', port: 4180, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 40000 },
});
