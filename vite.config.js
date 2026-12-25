import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Set BASE=./ to build a version that works from any folder
  base: process.env.BASE || '/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // The browser only ever talks to Vite. Vite forwards /api to Express,
    // so there is no cross-origin (CORS) setup to maintain.
    proxy: {
      '/api': 'http://127.0.0.1:4000',
    },
  },
  build: {
    // three.js alone is larger than Vite's default 500 kB warning.
    chunkSizeWarningLimit: 2000,
  },
});
