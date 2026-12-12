import { cp } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';

/** Budget from the spec: the whole widget must stay under 30 KB gzipped. */
const MAX_GZIP_BYTES = 30 * 1024;

/** Fails the build if chatbot.js grows past the budget, and prints its size. */
function sizeBudget(): Plugin {
  return {
    name: 'size-budget',
    writeBundle(options) {
      const file = `${options.dir ?? 'dist'}/chatbot.js`;
      const raw = readFileSync(file);
      const gzipped = gzipSync(raw, { level: 9 }).byteLength;
      const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
      this.info(
        `chatbot.js: ${kb(raw.byteLength)} raw, ${kb(gzipped)} gzip (budget ${kb(MAX_GZIP_BYTES)})`,
      );
      if (gzipped > MAX_GZIP_BYTES) {
        this.error(`chatbot.js is ${kb(gzipped)} gzipped, over the ${kb(MAX_GZIP_BYTES)} budget`);
      }
    },
  };
}

/** Copies the demo page and example content next to chatbot.js, so Vercel serves them too. */
function copyStaticPages(): Plugin {
  return {
    name: 'copy-static-pages',
    async writeBundle(options) {
      const out = options.dir ?? 'dist';
      await cp('demo', `${out}/demo`, { recursive: true });
      await cp('examples', `${out}/examples`, { recursive: true });
    },
  };
}

export default defineConfig(({ mode }) => ({
  // No public/ dir: the only static assets are copied explicitly above.
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    sourcemap: mode === 'development',
    minify: mode !== 'development',
    lib: {
      entry: 'src/widget/index.ts',
      name: 'PortfolioAssistantWidget',
      formats: ['iife'],
      fileName: () => 'chatbot.js',
    },
  },
  plugins: [sizeBudget(), copyStaticPages()],
}));
