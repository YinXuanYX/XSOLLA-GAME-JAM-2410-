import { defineConfig } from 'vite';
import race from './server/vite.js';
import { courseCards } from './tools/cards.mjs';

// Build the module worker in the same Rollup graph as the page. Both then import
// the same hashed files for Three, the course data and the scenery builders.
function mapWorker() {
  const name = 'virtual:map-worker';
  let serving;
  return {
    name: 'map-worker',
    configResolved(config) { serving = config.command === 'serve'; },
    resolveId(id) { if (id === name) return '\0' + name; },
    load(id) {
      if (id !== '\0' + name) return;
      if (serving) return 'export default "/src/world/maker.js"';
      const entry = this.emitFile({ type: 'chunk', id: './src/world/maker.js' });
      return `export default import.meta.ROLLUP_FILE_URL_${entry}`;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [race(), mapWorker(), courseCards()],
  server: {
    port: 3000,
    open: false,
    hmr: process.env.NO_HMR ? false : undefined,
  },
  build: {
    target: 'esnext',
  },
});
