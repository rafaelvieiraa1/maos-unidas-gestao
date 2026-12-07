import { defineConfig, devices } from '@playwright/test';

/**
 * Testes ponta a ponta no build de PRODUÇÃO (com service worker e a mesma CSP da Vercel),
 * em viewport de celular 390x844 (especificação, seção 6). Usa o Google Chrome instalado.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4300',
    channel: process.env['PW_CHANNEL'] ?? 'chrome',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'pt-BR',
    timezoneId: 'America/Fortaleza',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'celular-390x844', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } } }],
  webServer: {
    command: 'node scripts/servir-dist.mjs',
    url: 'http://localhost:4300',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
