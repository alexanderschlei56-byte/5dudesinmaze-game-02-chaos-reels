import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: './smoke/devRgsQa.ts',
    target: 'node22',
    outDir: 'dist-dev-rgs-qa',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      output: {
        entryFileNames: 'dev-rgs-qa.mjs'
      }
    }
  }
});
