import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build works from any folder on a site.
  base: './',
  // three.js is most of the bundle, loaded once
  build: { chunkSizeWarningLimit: 1000, rollupOptions: { input: ['index.html', 'waitlist/index.html'] } },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 30000 },
});
