import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 3000,
    open: false,
    hmr: process.env.NO_HMR ? false : undefined,
  },
  build: {
    target: 'esnext',
  },
});
