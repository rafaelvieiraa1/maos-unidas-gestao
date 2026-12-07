# Arquitetura — Mãos Unidas Gestão

## 1. Visão geral

**Monolito modular em 3 camadas, adaptado ao modelo Offline-First (Local-First).** A comunicação é sempre
unidirecional: `Apresentação → Regras de Negócio → Persistência`.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ APRESENTAÇÃO  src/app/features/* · src/app/shared/components/*            │
│  Telas mobile-first (botões ≥ 48 px), formulários reativos, sem cálculo   │
│  nem acesso direto ao banco. Lê signals dos serviços.                     │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ chama métodos / lê signals
┌───────────────▼──────────────────────────────────────────────────────────┐
│ REGRAS DE NEGÓCIO  src/app/core/services/                                 │
│  EntregaService   trava mensal (1 cesta/família/mês), família ativa      │
│  EstoqueService   FEFO, faixas vermelho/amarelo/verde, baixa sem negativo│
│  EscalaService    turnos, confirmação, 1 alocação por pessoa/período,     │
│                   alerta de falta (<3) ou excesso (>8) de equipe          │
│  FamiliaService   cadastro único (hash do CPF), ativar/inativar           │
│  *.regras.ts      funções puras (testadas isoladamente)                   │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ usa repositórios
┌───────────────▼──────────────────────────────────────────────────────────┐
│ PERSISTÊNCIA  src/app/core/data/                                          │
│  banco-local.ts        Dexie (IndexedDB) — grava TUDO primeiro aqui        │
│  repositorios/*        acesso tipado + transações que imitam constraints  │
│  sync/motor-…service   envia pendências e recebe a nuvem em 2º plano      │
│  cliente-supabase      SDK Supabase carregado sob demanda (lazy)          │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ HTTPS (PostgREST, consultas parametrizadas)
┌───────────────▼──────────────────────────────────────────────────────────┐
│ SUPABASE (plano gratuito)  Auth (bcrypt, JWT curto + refresh) ·          │
│  PostgreSQL com constraints, gatilhos e Row Level Security · Edge Function│
└──────────────────────────────────────────────────────────────────────────┘
```

Camadas transversais: `core/auth` (autenticação e guards), `core/errors` (ErrorHandler global),
`core/ui` (avisos/toasts), `core/utils` (CPF, datas, UUID, texto).

## 2. Fluxo offline-first de uma entrega

1. Voluntário toca **Confirmar Entrega de Cesta** (Tela 2).
2. `EntregaService.registrarEntrega()` gera o UUID v4 no cliente, calcula `mes_referencia` (`AAAA-MM`) e chama
   `EntregaRepository.inserirComTravaMensal()`.
3. O repositório abre **uma transação** no IndexedDB: confere família ativa e ausência de entrega no mês
   (índice composto `[familia_id+mes_referencia]`) e grava com `sincronizado: false`. Dois toques rápidos geram uma
   única entrega.
4. A Tela 3 mostra o resultado na hora ("Salvo offline"). O selo da Tela 1 passa a contar a pendência.
5. Quando há rede, o `MotorSincronizacaoService` envia; o banco reaplica a regra (UNIQUE + gatilho que recalcula o
   mês no fuso America/Fortaleza). A Tela 3 muda ao vivo para "Sincronizado com a nuvem".

## 3. Motor de sincronização

**Gatilhos:** volta da conexão (evento `online`), novo registro pendente (debounce 1,5 s), intervalo de 60 s,
botão "Sincronizar agora".

**Ordem do envio** (respeita as chaves estrangeiras): famílias → lotes → turnos → entregas → movimentações.
Depois, **recebe** o estado da nuvem (paginado de 1000 em 1000) e mescla sem sobrescrever pendências locais.

| Conflito                                                | Tratamento                                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------------- |
| Mesma família (CPF) cadastrada em 2 aparelhos offline    | Unifica no registro da nuvem e redireciona as entregas locais para ele     |
| 2ª cesta da mesma família no mês feita em outro aparelho | Entrega marcada como **conflito** e exibida em vermelho na Tela 1 para ciência |
| Baixa maior que o saldo da nuvem                         | Movimentação recusada (`ESTOQUE_INSUFICIENTE`) e saldo real recarregado    |
| Edição concorrente de família/turno                      | "Última escrita vence" por `atualizado_em` (gatilho no banco)              |
| Alocação repetida de voluntário                          | Vale a da nuvem (UNIQUE voluntário + data + período)                       |
| Sessão expirada                                          | Nada é perdido; selo pede "Entrar novamente" e o envio continua após login |

**Por que movimentações de estoque?** Se dois aparelhos offline dessem baixa no mesmo lote gravando o saldo final,
um apagaria o outro. Registrando cada baixa como movimento, o banco aplica todas em sequência (com bloqueio de linha)
— e ainda fica o histórico de descartes por vencimento (Meta 12.3).

Mitigação operacional recomendada (especificação 5.2): no mutirão, separar bancadas por aparelho e conferir o selo
de sincronização na Tela 1.

## 4. Autenticação e sessão

- **Nuvem:** Supabase Auth (`signInWithPassword`); perfil lido de `public.voluntarios`; contas criadas pela
  coordenação via Edge Function (cadastro público desativado).
- **Offline:** após o primeiro acesso online, o app abre sem internet por até **14 dias** (`diasMaximosOffline`).
- **Sair:** revoga a sessão no servidor (`signOut`), apaga IndexedDB, sessão local e `sessionStorage`. Se houver
  pendências, avisa e oferece "Sincronizar e sair".
- **Demonstração:** contas fictícias verificadas localmente (SHA-256) quando não há Supabase configurado.

## 5. Modelo de dados

```
auth.users 1──1 voluntarios 1──N voluntarios_turnos
                    │
                    ├──N entregas_cestas N──1 familias
                    └──N movimentacoes_estoque N──1 lotes_estoque
```

| Tabela                   | Destaques                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| `voluntarios`            | 1:1 com `auth.users`; `perfil_acesso` coordenadora/voluntario; criado por gatilho         |
| `familias`               | `documento_cpf` mascarado + `documento_cpf_hash` UNIQUE; `qtd_moradores ≥ 1`; status      |
| `entregas_cestas`        | UNIQUE `(familia_id, mes_referencia)`; data não futura; sem update/delete                 |
| `lotes_estoque`          | validade obrigatória; `quantidade_atual ≥ 0`; `status_alerta` calculado por gatilho       |
| `movimentacoes_estoque`  | baixas (distribuição, descarte por vencimento, ajuste); aplicadas ao saldo por gatilho    |
| `voluntarios_turnos`     | UNIQUE `(voluntario_id, data_turno, periodo)`; voluntário só altera a própria presença    |
| `lotes_fefo` (visão)     | lotes com saldo em ordem FEFO e status recalculado para hoje                              |

No IndexedDB as mesmas tabelas existem com índices para busca (`nome_busca`), FEFO (`data_validade`) e trava mensal
(`[familia_id+mes_referencia]`). Valores booleanos não são indexáveis no IndexedDB, por isso pendências são contadas
por filtro (volume pequeno).

## 6. Desempenho

- Rotas com **lazy loading**; SDK do Supabase (≈ 50 KB gzip) carregado só no modo nuvem e depois da 1ª tela.
- Pacote inicial ≈ 118 KB gzip (Angular zoneless + Dexie); CSS ≈ 5 KB gzip; fontes do sistema (sem download).
- Service Worker faz *prefetch* de todo o app: a segunda abertura e o uso offline não dependem da rede.
- Mudança de dados propaga por `liveQuery` (Dexie) → signals → telas OnPush.
