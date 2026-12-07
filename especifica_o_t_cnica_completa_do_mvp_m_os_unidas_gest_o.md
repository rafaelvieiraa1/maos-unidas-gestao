# Especificação Técnica Completa do MVP — Mãos Unidas Gestão

> **Instrução para IA Construtora (Claude):** Este documento contém a especificação integral (arquitetura, regras de negócio, stack tecnológica, modelagem de dados, segurança OWASP, acessibilidade WCAG AA, desempenho e blueprint das telas) para o desenvolvimento e prototipação do MVP **Mãos Unidas Gestão**. Siga rigorosamente as restrições de escopo, arquitetura e acessibilidade descritas abaixo.

---

## 1. Contexto, Propósito e Público-Alvo

* **Nome do Projeto:** Mãos Unidas Gestão
* **Parceiro Comunitário:** Instituto Mãos Unidas do Bairro (ONG localizada no bairro Mangabeira, João Pessoa – PB).
* **Volume Operacional:** Atende cerca de **120 famílias vulneráveis** com cestas básicas, assistência social e oficinas.
* **Contato Principal:** Ana Paula Silva (Coordenadora Geral).
* **Alinhamento Social (ODS da ONU):** **ODS 2 (Fome Zero e Agricultura Sustentável)** — especificamente **Meta 2.1** (acesso equitativo a alimentos seguros) e **Meta 12.3** (redução do desperdício de alimentos).
* **Problemas Reais a Resolver:**
  1. **Desperdício por vencimento:** Alimentos vencem no estoque porque o controle em caderno/planilha não aplica ordenação por validade (FEFO).
  2. **Entregas duplicadas:** Algumas famílias retiram cesta básica duas vezes no mesmo mês enquanto outras ficam sem, devido a listas impressas desatualizadas.
  3. **Escala desorganizada:** Turnos de voluntários combinados no WhatsApp resultam em dias com excesso ou falta de equipe no galpão.
* **Usuários Diretos e Condições de Uso:**
  * **Perfis:** Coordenadora e voluntários rotativos.
  * **Faixa etária:** 22 a 55 anos.
  * **Restrições ambientais:** Baixa familiaridade digital, uso em **smartphones pessoais** em pé e com pressa no galpão, iluminação variável e **internet móvel instável ou ausente**.
  * **Orçamento de TI:** Zero (100% gratuito em hospedagem e banco de dados).

---

## 2. Escopo do MVP vs. Fora do Escopo

### 2.1 Incluído no MVP (Obrigatório)
* **RF01 — Cadastro Único de Famílias:** Cadastro sem duplicidade de CPF (mascarado/hash), funcionando offline.
* **RF02 — Registro de Entrega de Cesta com Trava Mensal:** Vincula entrega à família ativa e ao voluntário, bloqueando automaticamente uma segunda retirada no mesmo mês (`AAAA-MM`), funcionando offline.
* **RF03 — Controle de Estoque e Ordenação FEFO:** Cadastro e baixa de lotes com data de validade obrigatória, ordenação automática *First Expire, First Out* e alertas visuais multimodais (cor + ícone + texto).
* **RF04 — Agenda de Turnos de Voluntários:** Visualização de turnos e confirmação de presença em um toque.

### 2.2 Desejável (Fora do Protótipo Inicial)
* **RF05 — Relatório Consolidado Mensal e Exportação:** Adiado para evolução pós-piloto para manter o protótipo enxuto.

### 2.3 Explicitamente Fora do Escopo (NÃO Implementar)
* Controle financeiro ou processamento de pagamentos.
* Disparo automático de mensagens via WhatsApp ou SMS.
* Leitura de código de barras ou notas fiscais pela câmera.
* Coleta de dados sensíveis excedentes (renda familiar, histórico médico, escolaridade ou endereço completo com número da residência).

---

## 3. Arquitetura Lógica e Stack Tecnológica

### 3.1 Padrão Arquitetural
* **Padrão:** **Arquitetura Monolítica Modular em Camadas (3 Camadas) adaptada ao modelo Offline-First (Local-First)**.
* **Comunicação Unidirecional:** `Camada de Apresentação (Components)` → `Camada de Regras de Negócio (Services)` → `Camada de Persistência (Repositories / IndexedDB + Supabase Sync)`.
* **Separação de Responsabilidades:**
  1. **Apresentação (Angular Components + Templates):** Captura ações do usuário e renderiza telas mobile-first com botões grandes. Não contém lógica de cálculo ou acesso direto ao banco.
  2. **Domínio / Regras de Negócio (Angular Injectable Services):** Isola validações críticas (`EstoqueService` para regra FEFO e faixas de alerta; `EntregaService` para trava mensal de duplicidade; `EscalaService` para validação de turnos).
  3. **Persistência (Repositórios Dexie.js + Adaptador Supabase):** Grava toda operação imediatamente no **IndexedDB** local com flag `sincronizado: false` e sincroniza em segundo plano com o **PostgreSQL (Supabase)** quando a rede estabiliza.

### 3.2 Stack Tecnológica Oficial
* **Framework Principal:** Angular 19+ / TypeScript 5.6+ (Runtime: Node.js 22 LTS).
* **PWA / Offline:** `@angular/pwa` (`@angular/service-worker` 19+) para cache de assets estáticos e instalação direta na tela inicial do celular.
* **Estilização:** Tailwind CSS 3.4+ (ou 4.0+) — mobile-first, sem bibliotecas pesadas de UI.
* **Persistência Local:** `dexie` 4.0+ (wrapper tipado para IndexedDB).
* **Backend-as-a-Service / Nuvem:** `@supabase/supabase-js` 2.45+ (Auth + PostgREST + PostgreSQL).
* **Hospedagem:** Vercel (plano gratuito, CDN + HTTPS nativo) + Supabase (plano gratuito, 500 MB DB).
* **Variáveis de Ambiente (Fora do Código):** `SUPABASE_URL` e `SUPABASE_ANON_KEY` (nunca expor `service_role` no frontend ou Git).

---

## 4. Modelagem de Dados (PostgreSQL + IndexedDB)

Todas as chaves primárias utilizam **UUID v4 gerado no cliente** para permitir criação offline sem colisão.

### 4.1 Tabela `familias`
* `id`: `UUID` (PK, obrigatório)
* `nome_responsavel`: `TEXT` (obrigatório, não vazio)
* `documento_cpf`: `TEXT` (obrigatório, **UNIQUE** — armazenado como hash/parcial mascarado, ex.: `***.482.914-**`)
* `telefone_contato`: `TEXT` (opcional)
* `bairro_referencia`: `TEXT` (obrigatório — sem endereço completo)
* `qtd_moradores`: `INTEGER` (obrigatório, `CHECK (qtd_moradores >= 1)`)
* `status`: `TEXT` (obrigatório, `CHECK (status IN ('ativo', 'inativo'))`, padrão `'ativo'`)
* `criado_em`: `TIMESTAMPTZ` (obrigatório)
* `atualizado_em`: `TIMESTAMPTZ` (obrigatório)
* `sincronizado`: `BOOLEAN` (obrigatório, padrão `false` offline)
* **Relacionamento:** `1:N` com `entregas_cestas` via `familia_id`.

### 4.2 Tabela `entregas_cestas`
* `id`: `UUID` (PK, obrigatório)
* `familia_id`: `UUID` (FK → `familias.id`, obrigatório)
* `voluntario_id`: `UUID` (FK → `voluntarios_turnos.id`, obrigatório)
* `data_entrega`: `TIMESTAMPTZ` (obrigatório, não pode ser futura)
* `mes_referencia`: `TEXT` (obrigatório, formato `'AAAA-MM'`, ex.: `'2026-12'`)
* `observacao`: `TEXT` (opcional)
* `sincronizado`: `BOOLEAN` (obrigatório, padrão `false` offline)
* **Regras Críticas:**
  * **Unicidade Composta:** `UNIQUE (familia_id, mes_referencia)` — garante no banco e na regra de negócio que cada família receba no máximo 1 cesta por mês.
  * **Sem exclusão física:** Mantém histórico íntegro para prestação de contas.

### 4.3 Tabela `lotes_estoque`
* `id`: `UUID` (PK, obrigatório)
* `nome_item`: `TEXT` (obrigatório)
* `categoria`: `TEXT` (obrigatório, `'graos' | 'enlatados' | 'pereciveis' | 'higiene' | 'outros'`)
* `quantidade_atual`: `INTEGER` (obrigatório, `CHECK (quantidade_atual >= 0)`)
* `unidade_medida`: `TEXT` (obrigatório, `'kg' | 'un' | 'litro' | 'pacote'`)
* `data_validade`: `DATE` (obrigatório)
* `data_entrada`: `DATE` (obrigatório)
* `status_alerta`: `TEXT` (calculado/obrigatório, `'verde' | 'amarelo' | 'vermelho'`)
* `sincronizado`: `BOOLEAN` (obrigatório)
* **Regra de Cálculo FEFO (`status_alerta`):**
  * **Vermelho:** vence em `<= 7 dias` (prioridade máxima).
  * **Amarelo:** vence entre `8 e 20 dias` (atenção).
  * **Verde:** vence em `> 20 dias` (normal).
  * Listagem sempre ordenada por `data_validade ASC`.

### 4.4 Tabela `voluntarios_turnos`
* `id`: `UUID` (PK, vinculado ao `auth.users.id` do Supabase Auth)
* `nome_completo`: `TEXT` (obrigatório)
* `perfil_acesso`: `TEXT` (obrigatório, `'coordenadora' | 'voluntario'`)
* `data_turno`: `DATE` (obrigatório)
* `periodo`: `TEXT` (obrigatório, `'manha' | 'tarde'`)
* `funcao_alocada`: `TEXT` (obrigatório, `'triagem_estoque' | 'entrega_cestas'`)
* `confirmacao_presenca`: `TEXT` (obrigatório, `'confirmado' | 'pendente' | 'ausente'`)
* **Regras Críticas:**
  * Senha gerenciada exclusivamente pelo **Supabase Auth** (hash **bcrypt** + salt; nunca em texto limpo, MD5 ou SHA-1).
  * Apenas `'coordenadora'` pode criar novos turnos ou ativar/inativar famílias.
  * Cada voluntário tem apenas 1 confirmação ativa por `(data_turno, periodo)`.

---

## 5. Requisitos Não Funcionais (Segurança, Desempenho e Acessibilidade)

### 5.1 Segurança e OWASP (RNF01 e RNF02)
* **Autenticação:** Obrigatória para todas as telas (sem acesso anônimo). Senha mínima de 8 caracteres (letras + números), tráfego exclusivo **HTTPS/TLS**, JWT com expiração curta + *refresh token*, *rate limiting* contra força bruta e botão "Sair" que invalida sessão e limpa cache sensível.
* **Autorização (OWASP A01):** *Route Guards* (`CanActivate`) no Angular + políticas **Row Level Security (RLS)** no PostgreSQL validando `auth.uid()` e `perfil_acesso` em cada operação.
* **Injeção SQL (OWASP A03):** Uso exclusivo de consultas parametrizadas via Supabase JS SDK + validação dupla (Angular Reactive Forms no cliente + constraints SQL no servidor).
* **XSS (OWASP A03):** Sanitização automática nativa do Angular (`{{ }}`), proibição de `bypassSecurityTrustHtml`, rejeição de tags HTML em inputs e cabeçalho **CSP** na hospedagem.
* **Erros e Segredos (OWASP A02/A05/A06):** `ErrorHandler` global no Angular convertendo erros técnicos em mensagens amigáveis em português (sem stack traces ou nomes de tabelas); auditoria via `npm audit`.

### 5.2 Desempenho e Portabilidade (RNF03)
* **Dispositivos Suportados:** Android 10+ (Chrome 120+), iOS 15+ (Safari 15+) e navegadores desktop modernos.
* **Metas de Carregamento:**
  * Carga inicial (*cold start* em Slow 4G — 1,6 Mbps / 750 kbps / 150 ms RTT, massa de 150 famílias, 300 entregas, 80 lotes): **TTI <= 2,5 segundos** (mediana de 5 medições).
  * Abertura offline/cache via Service Worker: **<= 0,8 segundo**.
* **Mitigação de Conflito Offline:** Chaves determinísticas (`familia_id + mes_referencia`), selo visível de status de sincronização na Tela 1 e separação operacional por bancada no dia do mutirão.

### 5.3 Acessibilidade Operacional (RNF04 — WCAG AA)
* **Áreas de Toque:** Mínimo **44x44px** (recomendado **48px a 56px** de altura nos botões e cards principais) com espaçamento mínimo de **8px a 12px** entre elementos.
* **Contraste e Tipografia:** Razão de contraste mínima **4,5:1**, fonte sem serifa tamanho base **>= 16px** (18px em campos de busca), suporte a zoom de **200%** sem quebra de layout ou rolagem horizontal.
* **Alertas Multimodais:** Nenhuma informação pode depender apenas de cor. Sempre combinar **Cor + Ícone Geométrico + Rótulo Textual Explícito**.
* **Semântica:** Todos os inputs com `<label>` persistente associado, foco visível de alto contraste, `aria-label` em ícones e meta **Lighthouse Accessibility >= 90**.

---

## 6. Blueprint das 3 Telas Principais do Protótipo

O protótipo deve cobrir exatamente o fluxo linear e cíclico abaixo, otimizado para viewport mobile (ex.: `390x844px`), usando **apenas os dados fictícios especificados**.

### Tela 1 — Entrada Principal e Menu Inicial
* **Cabeçalho:** Título `"Mãos Unidas Gestão"`, saudação `"Olá, Ana Paula Silva (Coordenadora)"` (ou `"Carlos Eduardo (Voluntário)"`), botão `"Sair"` no canto superior direito.
* **Selo Multimodal de Conexão:** Badge com ícone + cor + texto: `"Modo Offline Ativo — 2 registros aguardando sincronização"`.
* **Card de Escala do Dia (RF04):** `"Sábado, 08h às 12h — Entrega de Cestas (6 voluntários confirmados)"` com botão grande `"Confirmar Minha Presença"`.
* **3 Cartões Verticais Grandes de Navegação (altura >= 56px):**
  1. **Destaque Prioritário:** `"Registrar Entrega de Cesta"` → navega para Tela 2.
  2. `"Estoque e Validades (FEFO)"` → navega para Tela 3 (seção estoque).
  3. `"Escala de Voluntários"`.

### Tela 2 — Execução da Funcionalidade Central (Registrar Entrega de Cesta)
* **Cabeçalho:** Botão `"← Voltar ao Início"` e título `"Registrar Entrega de Cesta"`.
* **Busca (RF01):** Campo com `<label>` persistente `"Buscar família por nome ou CPF parcial"` (fonte 18px).
* **Lista de Resultados (cards clicáveis >= 52px):**
  * *Família 1 (Apta):* `"Maria José da Conceição"` | `"CPF ***.482.914-**"` | `"Mangabeira IV (4 moradores)"` | Badge `"Status: Ativa"`.
  * *Família 2 (Já atendida no mês):* `"Severina Oliveira Santos"` | `"CPF ***.719.302-**"` | `"Bancários (3 moradores)"` | Badge `"Última entrega: 04/12/2026"`.
* **Ação Secundária:** Botão `"Cadastrar Nova Família"`.
* **Ação Principal:** Card de resumo da família selecionada + botão primário largura total (altura 56px) `"Confirmar Entrega de Cesta"` → executa validação offline e navega para Tela 3.

### Tela 3 — Alertas e Resultados (Feedback de Entrega + Painel FEFO)
* **Cartão Superior de Resultado Multimodal (RF02):**
  * *Variante Aprovada (Verde + Ícone Visto):* `"Cesta Registrada com Sucesso"` — `"Maria José da Conceição — 06/12/2026 (Salvo offline)"`.
  * *Variante Bloqueada (Vermelho + Ícone X/Alerta):* `"Entrega Bloqueada: família já retirou cesta neste mês"` — `"Severina Oliveira Santos já recebeu cesta em Dezembro/2026"`.
* **Seção Inferior — Alertas de Validade do Estoque (FEFO - RF03):** Lista ordenada pela menor validade com badges multimodais:
  1. `"Leite em Pó (12 un)"` — `[Vermelho + Ícone Alerta] Vence em 4 dias`
  2. `"Feijão Carioca (30 kg)"` — `[Amarelo + Ícone Atenção] Vence em 15 dias`
  3. `"Arroz Branco (50 kg)"` — `[Verde + Ícone Ok] Vence em 45 dias`
* **Ações de Saída (altura >= 48px):** Botão primário `"Nova Entrega"` (volta para Tela 2) e botão secundário `"Voltar ao Início"` (volta para Tela 1).