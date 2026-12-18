import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Three.js alone pushes the bundle past the 500 kB default.
    chunkSizeWarningLimit: 700,
  },
});
