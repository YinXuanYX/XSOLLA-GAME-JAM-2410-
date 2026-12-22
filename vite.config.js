import { defineConfig } from 'vite';
import race from './server/vite.js';

export default defineConfig({
  base: './',
  plugins: [race()],
  server: {
    port: 3000,
    open: false,
    hmr: process.env.NO_HMR ? false : undefined,
  },
  build: {
    target: 'esnext',
  },
});
