import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: './smoke/stakeBooks.ts',
    target: 'node22',
    outDir: 'dist-books-smoke',
    emptyOutDir: true,
    minify: false,
    rollupOptions: { output: { entryFileNames: 'stake-books.mjs' } }
  }
});
