import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    // Paquete enlazado del workspace: prebundlarlo evita servir cada módulo de dist/esm por separado.
    include: ['@oasis/shared'],
    // Recompilar el prebundle cuando cambia el paquete compartido.
    exclude: [],
  },
  server: {
    port: 5173,
    // Mismo origen que el API en desarrollo (proxy), igual que Caddy en producción.
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**'],
    css: false,
    // Con la suite completa en paralelo, los formularios con combobox (300 ms de retardo) pasan de 5 s.
    testTimeout: 15_000,
  },
});
