import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: './smoke/featureVfx.ts',
    target: 'node22',
    outDir: 'dist-feature-smoke',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      output: {
        entryFileNames: 'feature-vfx.mjs'
      }
    }
  }
});
