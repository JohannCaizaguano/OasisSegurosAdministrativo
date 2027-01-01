import { defineConfig, devices } from '@playwright/test';

const BASE_URL = process.env.BASE_URL ?? process.env.WEB_URL ?? 'http://localhost:5173';

/**
 * Prueba e2e del flujo completo. Requiere la infraestructura levantada:
 *   docker compose -f compose.dev.yaml up -d && pnpm dev:chain && pnpm dev
 *
 * HT-09 (D9): `flujo-principal.spec.ts` corre en Chromium, Firefox y WebKit.
 */
export default defineConfig({
  testDir: './e2e',
  // Las colas BullMQ se limpian al arrancar y al cerrar: el worker (concurrencia 1) no
  // hereda el atraso de corridas anteriores y las esperas de ANCLADO no se saturan.
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  // Un solo API y un nodo Hardhat atienden a todos: más navegadores saturan la máquina y la cadena.
  workers: 2,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    locale: 'es-EC',
  },
  webServer: process.env.BASE_URL
    ? undefined
    : [
        {
          command: 'node test/start-servicios.mjs',
          cwd: '../api',
          url: 'http://localhost:3000/api/v1/health',
          reuseExistingServer: true,
          timeout: 90_000,
        },
        {
          command: 'pnpm dev',
          cwd: '.',
          url: 'http://localhost:5173',
          reuseExistingServer: true,
          timeout: 60_000,
        },
      ],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      testMatch: /flujo-principal\.spec\.ts$/,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      testMatch: /flujo-principal\.spec\.ts$/,
      use: { ...devices['Desktop Safari'] },
    },
  ],
});
