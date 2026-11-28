import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('world-countries.json')) {
            return 'world-atlas';
          }
          return undefined;
        },
      },
    },
  },
});
