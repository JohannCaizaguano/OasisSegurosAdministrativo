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
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return undefined;
          }
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/react-router')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/@tanstack/react-query')) {
            return 'vendor-query';
          }
          if (id.includes('/@radix-ui/')) {
            return 'vendor-radix';
          }
          if (id.includes('/lucide-react/')) {
            return 'vendor-icons';
          }
          if (id.includes('/zod/')) {
            return 'vendor-zod';
          }
          return undefined;
        },
      },
    },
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
