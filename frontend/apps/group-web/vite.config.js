import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { translateLocales, SOURCE_FILE } from './scripts/translate-locales.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Keeps src/locales/hi.js and gu.js in sync with en.js automatically:
 * on dev-server start, before every build, and whenever en.js is saved.
 * Never fails the build — untranslated strings fall back to English.
 */
function autoTranslate() {
  let running = Promise.resolve();
  const run = (logger) => {
    running = running.then(() =>
      translateLocales({
        log: { info: (m) => logger.info(m), warn: (m) => logger.warn(m) },
      }).catch((err) => logger.warn(`[translate] skipped: ${err.message}`))
    );
    return running;
  };
  let logger = console;
  return {
    name: 'bi-auto-translate',
    configResolved(config) {
      logger = config.logger;
    },
    buildStart() {
      return run(logger);
    },
    handleHotUpdate({ file }) {
      // path.relative is case-insensitive on Windows (drive letters differ)
      if (path.relative(file, SOURCE_FILE) === '') run(logger);
    },
  };
}

// Vite configuration for pure React application
export default defineConfig({
  plugins: [autoTranslate(), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    open: true,
  },
});
