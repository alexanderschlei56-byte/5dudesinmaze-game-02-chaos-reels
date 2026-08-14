import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: './smoke/audio.ts',
    target: 'node22',
    outDir: 'dist-audio-smoke',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      output: {
        entryFileNames: 'audio.mjs'
      }
    }
  }
});
