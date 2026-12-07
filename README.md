# Mãos Unidas Gestão

[![CI](https://github.com/rafaelvieiraa1/maos-unidas-gestao/actions/workflows/ci.yml/badge.svg)](https://github.com/rafaelvieiraa1/maos-unidas-gestao/actions/workflows/ci.yml)
[![Monitoramento](https://github.com/rafaelvieiraa1/maos-unidas-gestao/actions/workflows/monitoramento.yml/badge.svg)](https://github.com/rafaelvieiraa1/maos-unidas-gestao/actions/workflows/monitoramento.yml)

PWA **offline-first** para o **Instituto Mãos Unidas do Bairro** (Mangabeira, João Pessoa – PB), que atende cerca de
120 famílias com cestas básicas. Alinhado ao **ODS 2 (Fome Zero)**: Meta 2.1 (acesso a alimentos) e Meta 12.3
(menos desperdício).

| Problema real                                   | Solução no app                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| Alimentos vencem no estoque                      | **RF03** — lotes com validade obrigatória, ordenação **FEFO** e alertas cor + ícone + texto |
| Famílias retiram 2 cestas no mês, outras ficam sem | **RF01 + RF02** — cadastro único (sem CPF duplicado) e **trava mensal** que funciona offline |
| Escala combinada no WhatsApp (sobra ou falta gente) | **RF04** — turnos, confirmação em um toque e alerta de falta/excesso de equipe        |

> Especificação completa: [`especifica_o_t_cnica_completa_do_mvp_m_os_unidas_gest_o.md`](especifica_o_t_cnica_completa_do_mvp_m_os_unidas_gest_o.md)

---

## Começar em 1 minuto (Modo Demonstração)

Sem nenhuma configuração o app roda em **Modo Demonstração**: tudo fica no aparelho (IndexedDB) e já vem com os
dados fictícios da especificação.

```bash
npm install
npm start            # http://localhost:4200
```

Na tela de login use os botões de demonstração ou:

| Perfil       | E-mail                              | Senha            |
| ------------ | ----------------------------------- | ---------------- |
| Coordenadora | `ana.paula@maosunidas.example`      | `MaosUnidas2026` |
| Voluntário   | `carlos.eduardo@maosunidas.example` | `Voluntario2026` |

Para testar o **PWA/offline** de verdade (service worker só existe no build de produção):

```bash
npm run build && npm run servir:prod   # http://localhost:4300 (mesmos cabeçalhos/CSP da Vercel)
```

## Com a nuvem (Supabase + Vercel, plano gratuito)

1. Crie um projeto no Supabase e aplique `supabase/migrations/20261206000000_esquema_inicial.sql`.
2. Publique a Edge Function `supabase/functions/convidar-voluntario`.
3. Configure `SUPABASE_URL` e `SUPABASE_ANON_KEY` (variáveis de ambiente — nunca no código) e faça o deploy na Vercel.

Passo a passo completo, incluindo ajustes de segurança do Auth: **[docs/IMPLANTACAO.md](docs/IMPLANTACAO.md)**.

---

## Telas

| Tela                                    | Rota                  | Requisito          |
| --------------------------------------- | --------------------- | ------------------ |
| Apresentação pública do projeto (sem login) | `/sobre`          | —                  |
| Login                                   | `/login`              | RNF01              |
| **Tela 1** — Início (selo de conexão, escala do dia, menu) | `/`    | RF04, RNF03        |
| **Tela 2** — Registrar Entrega de Cesta  | `/entregas/nova`      | RF01, RF02         |
| **Tela 3** — Resultado + Alertas FEFO    | `/entregas/resultado` | RF02, RF03         |
| Cadastrar Nova Família                   | `/familias/nova`      | RF01               |
| Famílias (ativar/inativar — coordenação) | `/familias`           | RF01               |
| Estoque e Validades (FEFO) + baixa       | `/estoque`            | RF03               |
| Cadastrar Novo Lote                      | `/estoque/novo-lote`  | RF03               |
| Escala de Voluntários                    | `/escala`             | RF04               |
| Novo Turno (coordenação)                 | `/escala/novo-turno`  | RF04               |
| Voluntários (coordenação)                | `/voluntarios`        | RNF01              |

## Stack

Angular 22 (standalone, zoneless, signals) · TypeScript 6 · Tailwind CSS 4 · `@angular/service-worker` (PWA) ·
Dexie 4 (IndexedDB) · Supabase JS 2 (Auth + PostgREST + PostgreSQL) · Vercel · Vitest · Playwright + axe-core.
Node.js 22 LTS ou superior.

## Arquitetura (resumo)

Monolito modular em **3 camadas**, **offline-first**, comunicação unidirecional:

```
Apresentação (features/*, shared/components)   → telas mobile-first, sem regra de negócio
        ↓
Regras de negócio (core/services/*.service.ts)  → EntregaService (trava mensal), EstoqueService (FEFO),
        ↓                                         EscalaService (turnos), FamiliaService (cadastro único)
Persistência (core/data/*)                      → Repositórios Dexie (IndexedDB) + Motor de Sincronização ⇄ Supabase
```

Toda operação é gravada **primeiro no IndexedDB** com `sincronizado: false`; o motor envia em segundo plano quando há
rede e trata conflitos. Detalhes: **[docs/ARQUITETURA.md](docs/ARQUITETURA.md)**.

```
src/app/
├── core/
│   ├── auth/          AuthService, guards (CanActivate), limitador de tentativas
│   ├── config/        modo nuvem × demonstração (variáveis de ambiente)
│   ├── data/          banco-local (Dexie), repositórios, sync (motor + conectividade), seed
│   ├── errors/        ErrorHandler global + mensagens amigáveis
│   ├── models/        tipos de domínio (espelham as tabelas)
│   ├── services/      regras de negócio (*.service.ts) e regras puras testáveis (*.regras.ts)
│   ├── ui/            avisos (toasts), estratégia de título
│   └── utils/         CPF, datas, texto, UUID
├── features/          telas (lazy loading por rota)
└── shared/            componentes (selo multimodal, painel FEFO, diálogo, ícones) e validadores
supabase/              migração SQL (tabelas, constraints, RLS, gatilhos), Edge Function, config, testes do banco
e2e/                   testes ponta a ponta (Playwright) com verificação de acessibilidade (axe)
scripts/               gerar-env, servir-dist, testar-banco, semear-supabase
```

## Scripts

| Comando                        | O que faz                                                                     |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `npm start`                    | Servidor de desenvolvimento (gera `env.generated.ts` antes)                   |
| `npm run build`                | Build de produção em `dist/maos-unidas-gestao/browser`                        |
| `npm test`                     | Testes unitários e de integração (Vitest + IndexedDB em memória)              |
| `npm run e2e`                  | Build + testes ponta a ponta no Chrome (390×844) com axe WCAG 2.1 AA          |
| `npm run servir:prod`          | Serve o build com a mesma CSP/cabeçalhos da Vercel                            |
| `bash scripts/testar-banco.sh` | Aplica a migração num PostgreSQL 16 (Docker) e testa RLS, trava mensal, FEFO  |
| `npm run auditoria`            | `npm audit` das dependências de produção                                      |

## Integração Contínua

O workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) roda em todo Pull Request e push na `main`:

| Job | O que faz |
| --- | --- |
| Testes (Vitest) + build | `npm ci`, `npm audit` (produção), `npm test` e `npm run build` |
| Testes do banco | `scripts/testar-banco.sh` — migração + RLS/constraints num PostgreSQL 16 (Docker) |
| E2E | `npm run e2e` — Playwright no Chrome (390×844) com axe WCAG 2.1 AA |

Nenhum segredo é usado: sem variáveis do Supabase o app é gerado em Modo Demonstração.

## Monitoramento de produção

Produção: **<https://maos-unidas-gestao.vercel.app>** (apresentação pública em [`/sobre`](https://maos-unidas-gestao.vercel.app/sobre)).

O workflow [`.github/workflows/monitoramento.yml`](.github/workflows/monitoramento.yml) roda **a cada 10 minutos**
(e sob demanda) o script [`scripts/verificar-producao.sh`](scripts/verificar-producao.sh), que verifica:

| Verificação | Critério de UP |
| --- | --- |
| Front-end (Vercel): `/` e `/sobre` | HTTP 200 com o HTML do app |
| Pacote do app (`main-*.js`) | HTTP 200 |
| PWA: `ngsw.json` | manifesto do service worker válido |
| Segurança | cabeçalhos CSP e HSTS presentes |
| Back-end (Supabase Auth): `/auth/v1/health` | HTTP 200 |

Cada verificação tem 3 tentativas (15 s de intervalo) e falha se a resposta passar de 10 s. Se algo cair (**DOWN**):
a execução fica vermelha (o GitHub envia e-mail) e é aberta a issue **"🔴 Produção fora do ar (DOWN)"** com a
tabela do que falhou. Quando a produção volta (**UP**), a próxima execução comenta na issue e a fecha. Para testar
o alerta: *Actions → Monitoramento → Run workflow → Simular uma queda*.

```bash
bash scripts/verificar-producao.sh            # verifica a produção daqui do terminal
```

## Resultados de verificação (06/12/2026)

| Verificação                                                         | Resultado                                         |
| ------------------------------------------------------------------- | ------------------------------------------------- |
| Testes unitários/integração (Vitest)                                | **52/52** ✔                                        |
| Testes E2E (Playwright, Chrome, 390×844) + axe WCAG 2.1 A/AA em cada tela | **9/9** ✔ — 0 violações, 0 erros de CSP/console |
| Testes do banco (PostgreSQL 16: RLS, constraints, gatilhos, reenvio idempotente) | **32/32** ✔                           |
| Lighthouse mobile (Slow 4G 1,6 Mbps / 150 ms RTT, CPU 4×) — login   | Desempenho 99 · Acessibilidade 100 · Boas práticas 100 · TTI 2,1 s |
| Tela 1, cold start com 150 famílias / 300 entregas / 80 lotes (5 medições) | **TTI mediana 2,3 s** (meta ≤ 2,5 s) · Acessibilidade 100 |
| Tela 1 aberta pelo cache do Service Worker (5 medições)             | **TTI mediana 0,8 s** (meta ≤ 0,8 s)               |
| Zoom 200% (195 px CSS) sem rolagem horizontal · alvos de toque ≥ 44 px | ✔ (teste automatizado)                          |
| `npm audit`                                                         | 0 vulnerabilidades                                |

Mapeamento requisito → código → teste: **[docs/RASTREABILIDADE.md](docs/RASTREABILIDADE.md)**.
Decisões e ajustes em relação à especificação: **[docs/DECISOES-TECNICAS.md](docs/DECISOES-TECNICAS.md)**.

## Fora do escopo (não implementado, conforme a especificação)

RF05 (relatório mensal/exportação — pós-piloto) · controle financeiro/pagamentos · envio de WhatsApp/SMS ·
leitura de código de barras/notas · coleta de renda, histórico médico, escolaridade ou endereço completo.
