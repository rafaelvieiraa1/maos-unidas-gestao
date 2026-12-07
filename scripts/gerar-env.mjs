#!/usr/bin/env node
/**
 * Gera `src/environments/env.generated.ts` a partir das variáveis de ambiente
 * SUPABASE_URL e SUPABASE_ANON_KEY (ou de um arquivo `.env` local).
 *
 * - Os segredos ficam FORA do código-fonte e do Git (o arquivo gerado é ignorado).
 * - Sem as variáveis, o app roda em "Modo Demonstração" (100% local, sem nuvem).
 * - Se alguém tentar usar a chave `service_role` (ou `sb_secret_...`), o build é abortado.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const destino = resolve(raiz, 'src/environments/env.generated.ts');

function carregarDotEnv() {
  const caminho = resolve(raiz, '.env');
  if (!existsSync(caminho)) return {};
  const valores = {};
  for (const linha of readFileSync(caminho, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    valores[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return valores;
}

const dotEnv = carregarDotEnv();
const url = (process.env.SUPABASE_URL ?? dotEnv.SUPABASE_URL ?? '').trim();
const chave = (process.env.SUPABASE_ANON_KEY ?? dotEnv.SUPABASE_ANON_KEY ?? '').trim();

function papelDoJwt(token) {
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8'));
    return payload.role ?? null;
  } catch {
    return null;
  }
}

if (chave) {
  if (chave.startsWith('sb_secret_') || papelDoJwt(chave) === 'service_role') {
    console.error(
      '\n[gerar-env] ERRO: a chave informada é uma chave SECRETA (service_role).\n' +
        'Use apenas a chave pública "anon"/"publishable" no frontend. Build abortado.\n',
    );
    process.exit(1);
  }
}

if ((url && !chave) || (!url && chave)) {
  console.error('[gerar-env] ERRO: informe SUPABASE_URL e SUPABASE_ANON_KEY juntas.');
  process.exit(1);
}

// HTTPS obrigatório; HTTP só para o Supabase local da CLI (supabase start).
if (url && !/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(url)) {
  console.error('[gerar-env] ERRO: SUPABASE_URL deve usar HTTPS.');
  process.exit(1);
}

const conteudo = `// ARQUIVO GERADO AUTOMATICAMENTE por scripts/gerar-env.mjs — NÃO EDITAR E NÃO VERSIONAR.
export const ENV_GERADO = {
  supabaseUrl: ${JSON.stringify(url)},
  supabaseAnonKey: ${JSON.stringify(chave)},
} as const;
`;

mkdirSync(dirname(destino), { recursive: true });
const anterior = existsSync(destino) ? readFileSync(destino, 'utf8') : '';
if (anterior !== conteudo) writeFileSync(destino, conteudo);

console.log(
  url
    ? '[gerar-env] Supabase configurado — modo NUVEM (sincronização ativa).'
    : '[gerar-env] Sem SUPABASE_URL/SUPABASE_ANON_KEY — modo DEMONSTRAÇÃO (somente local).',
);
