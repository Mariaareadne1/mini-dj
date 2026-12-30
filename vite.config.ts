import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const files = createHash('sha256');
for (const f of ['deck.bin', 'top-shade.webp', 'floor-shade.webp']) files.update(readFileSync(`public/${f}`));

export default defineConfig({
  define: { __FILES__: JSON.stringify(files.digest('hex').slice(0, 8)) },
  // Relative paths, so the build works from any folder on a site.
  base: './',
  // three.js is most of the bundle, loaded once
  build: { chunkSizeWarningLimit: 1000, rollupOptions: { input: ['index.html', 'waitlist/index.html', 'design/index.html'] } },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 30000 },
});
