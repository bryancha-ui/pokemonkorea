import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  css: { postcss: {} },
  server: { port: 3000 },
  plugins: [
    {
      name: 'strip-non-runtime-public-files',
      closeBundle() {
        // Keep authoring workbooks/notes in public/ untouched while excluding
        // nested ZIP/XLSX containers and scratch files from dist/ web bundles.
        for (const rel of ['assets/pokemon_dictionary.xlsx', 'assets/npc/Untitled']) {
          fs.rmSync(path.resolve(__dirname, 'dist', rel), { force: true });
        }
      },
    },
  ],
  build: {
    outDir: 'dist',
    // Stable framework chunks let returning mobile players reuse Phaser/Three/
    // Firebase from HTTP cache while individual story scenes remain lazy.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/phaser/')) return 'vendor-phaser';
          if (id.includes('/three/')) return 'vendor-three';
          if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'vendor-firebase';
          return 'vendor';
        },
      },
    },
    chunkSizeWarningLimit: 1800,
  },
});
