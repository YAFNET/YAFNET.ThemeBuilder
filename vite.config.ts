import { defineConfig } from 'vite';

export default defineConfig({
  // relative paths: the site runs in a sub folder of GitHub Pages
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 6000 }
});
