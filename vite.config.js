import { defineConfig } from 'vite';
import race from './server/vite.js';
import { courseCards } from './tools/cards.mjs';

// Build the module workers in the same Rollup graph as the page. Both then import
// the same hashed files for Three, the course data and the scenery builders.
const WORKERS = { 'virtual:map-worker': '/src/world/maker.js', 'virtual:body-worker': '/src/actors/sewing.js' };
function workers() {
  let serving;
  return {
    name: 'workers',
    configResolved(config) { serving = config.command === 'serve'; },
    resolveId(id) { if (WORKERS[id]) return '\0' + id; },
    load(id) {
      const file = WORKERS[id.slice(1)];
      if (id[0] !== '\0' || !file) return;
      if (serving) return `export default ${JSON.stringify(file)}`;
      const entry = this.emitFile({ type: 'chunk', id: `.${file}` });
      return `export default import.meta.ROLLUP_FILE_URL_${entry}`;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [race(), workers(), courseCards()],
  server: {
    port: 3000,
    open: false,
    hmr: process.env.NO_HMR ? false : undefined,
  },
  build: {
    target: 'esnext',
  },
});
