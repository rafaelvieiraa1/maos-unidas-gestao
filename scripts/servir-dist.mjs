#!/usr/bin/env node
/**
 * Servidor estático local do build de produção (para testes E2E, Lighthouse e PWA offline).
 * Aplica os MESMOS cabeçalhos de segurança do vercel.json (inclusive a CSP) e o fallback de SPA.
 * Uso: npm run build && npm run servir:prod   (porta padrão 4300, ou PORTA=xxxx)
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const raiz = resolve(fileURLToPath(new URL('..', import.meta.url)));
const pasta = join(raiz, 'dist/maos-unidas-gestao/browser');
const porta = Number(process.env.PORTA ?? 4300);

const vercel = JSON.parse(readFileSync(join(raiz, 'vercel.json'), 'utf8'));
const cabecalhosGlobais = Object.fromEntries(
  vercel.headers.find((h) => h.source === '/(.*)').headers.map((h) => [
    h.key,
    // Em http://localhost o upgrade para https quebraria os recursos.
    h.key === 'Content-Security-Policy' ? h.value.replace(/;\s*upgrade-insecure-requests/, '') : h.value,
  ]),
);
delete cabecalhosGlobais['Strict-Transport-Security'];

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

const SEM_CACHE = new Set(['/index.html', '/ngsw.json', '/ngsw-worker.js', '/safety-worker.js', '/manifest.webmanifest']);

if (!existsSync(pasta)) {
  console.error('Build não encontrado. Rode "npm run build" antes.');
  process.exit(1);
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let caminho = decodeURIComponent(url.pathname);
  let arquivo = normalize(join(pasta, caminho));
  if (!arquivo.startsWith(pasta + sep) && arquivo !== pasta) {
    res.writeHead(403).end();
    return;
  }
  if (!existsSync(arquivo) || statSync(arquivo).isDirectory()) {
    if (extname(caminho)) {
      res.writeHead(404, cabecalhosGlobais).end('Não encontrado');
      return;
    }
    caminho = '/index.html';
    arquivo = join(pasta, 'index.html');
  }
  const ext = extname(arquivo);
  let corpo = readFileSync(arquivo);
  const cabecalhos = {
    ...cabecalhosGlobais,
    'Content-Type': TIPOS[ext] ?? 'application/octet-stream',
    'Cache-Control': SEM_CACHE.has(caminho) ? 'no-cache' : 'public, max-age=31536000, immutable',
  };
  if (/gzip/.test(req.headers['accept-encoding'] ?? '') && /\.(js|css|html|json|webmanifest|svg|txt)$/.test(ext)) {
    corpo = gzipSync(corpo);
    cabecalhos['Content-Encoding'] = 'gzip';
  }
  res.writeHead(200, cabecalhos).end(corpo);
}).listen(porta, () => console.log(`Mãos Unidas Gestão (produção) em http://localhost:${porta}`));
