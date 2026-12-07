#!/usr/bin/env node
/**
 * Gera as capturas das 3 telas do protótipo (Modo Demonstração, dados 100% fictícios)
 * em viewport de celular 390x844 @2x. Saída: docs/telas/*.png
 *
 * Uso: npm run build && node scripts/servir-dist.mjs   (em outro terminal)
 *      node scripts/capturar-telas.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE_URL ?? 'http://localhost:4300';
const saida = fileURLToPath(new URL('../docs/telas/', import.meta.url));
mkdirSync(saida, { recursive: true });

const navegador = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' });
const contexto = await navegador.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'pt-BR',
  timezoneId: 'America/Fortaleza',
});
const page = await contexto.newPage();

async function capturar(nome, paginaInteira = false) {
  await page.waitForTimeout(400); // fim de transições
  await page.screenshot({ path: `${saida}${nome}.png`, fullPage: paginaInteira });
  console.log(`✔ docs/telas/${nome}.png`);
}

// Login como coordenadora (botão do Modo Demonstração)
await page.goto(`${BASE}/login`);
await page.getByRole('button', { name: 'Entrar como Ana Paula Silva (Coordenadora)' }).click();
await page.getByText('Olá, Ana Paula Silva (Coordenadora)').waitFor();

// TELA 1 — Início
await page.getByText(/Modo Offline Ativo/).waitFor();
await capturar('tela-1-inicio', true);

// TELA 2 — Registrar entrega: lista e família selecionada
await page.getByRole('link', { name: /Registrar Entrega de Cesta/ }).click();
await page.getByRole('heading', { level: 1, name: 'Registrar Entrega de Cesta' }).waitFor();
await capturar('tela-2a-busca-familias', true);
await page.getByRole('button', { name: /Maria José da Conceição/ }).click();
await page.getByRole('heading', { name: 'Família selecionada' }).waitFor();
await capturar('tela-2b-familia-selecionada', true);

// TELA 3 — Resultado aprovado + painel FEFO
await page.getByRole('button', { name: 'Confirmar Entrega de Cesta' }).click();
await page.getByRole('heading', { name: 'Cesta Registrada com Sucesso' }).waitFor();
await capturar('tela-3a-entrega-aprovada-fefo', true);

// TELA 3 — Entrega bloqueada (trava mensal)
await page.getByRole('link', { name: 'Nova Entrega' }).click();
await page.getByRole('button', { name: /Severina Oliveira Santos/ }).click();
await page.getByRole('button', { name: 'Confirmar Entrega de Cesta' }).click();
await page.getByRole('heading', { name: /Entrega Bloqueada/ }).waitFor();
await capturar('tela-3b-entrega-bloqueada', true);

await navegador.close();
