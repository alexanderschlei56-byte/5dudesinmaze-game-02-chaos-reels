import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: './smoke/replayQa.ts',
    target: 'node22',
    outDir: 'dist-replay-qa',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      output: {
        entryFileNames: 'replay-qa.mjs'
      }
    }
  }
});
