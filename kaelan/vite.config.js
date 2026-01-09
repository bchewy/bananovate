import { defineConfig } from 'vite';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default defineConfig({
  root: 'frontend/public',
  publicDir: '../../assets', // Serve assets from project root
  server: {
    port: 3000,
    open: true,
    fs: {
      // Allow serving files from project root
      allow: ['../..']
    }
  },
  build: {
    outDir: '../../dist',
    emptyOutDir: true
  }
});
