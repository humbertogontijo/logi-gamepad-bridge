import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const dir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(dir, 'test'),
  resolve: {
    alias: {
      'logi-gamepad-bridge': path.join(dir, 'src/index.ts'),
    },
  },
  server: {
    port: 5173,
    open: true,
  },
});
