import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: './smoke/integration.ts',
    target: 'node22',
    outDir: 'dist-smoke',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      output: {
        entryFileNames: 'integration.mjs'
      }
    }
  }
});
