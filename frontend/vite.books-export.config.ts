import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: '../publishing/export-books.ts',
    target: 'node22',
    outDir: 'dist-books-export',
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: 'export-books.mjs' } }
  }
});
