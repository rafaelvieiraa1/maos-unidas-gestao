# Rastreabilidade — Especificação → Código → Verificação

Legenda das verificações: **U** = teste unitário/integração (Vitest) · **E** = teste E2E (Playwright, `e2e/fluxo-principal.spec.ts`)
· **B** = teste do banco (`supabase/tests/10_regras_banco.sql`) · **L** = Lighthouse · **M** = inspeção manual.

## Requisitos funcionais

| Item | Requisito | Implementação | Verificação |
| ---- | --------- | ------------- | ----------- |
| RF01 | Cadastro único, sem CPF duplicado | `FamiliaService.cadastrar` (hash PBKDF2 + índice único `&documento_cpf_hash` no Dexie) · `familias.documento_cpf_hash UNIQUE` | U `servicos-offline.spec` · E "cadastro de família sem duplicidade" · B "CPF (hash) duplicado bloqueado" |
| RF01 | CPF mascarado/hash, nunca completo | `core/utils/cpf.ts` (`mascararCpf`, `gerarHashCpf`) · CHECK do formato `***.000.000-**` | U `cpf.spec` · B "CPF completo rejeitado" |
| RF01 | Funciona offline | Gravação no IndexedDB + fila de sincronização; duplicidade entre aparelhos unificada pelo motor | U · E "funciona offline" |
| RF01 | Busca por nome ou CPF parcial | `familia.regras.ts › buscarFamilias` (sem acento/maiúsculas; dígitos do CPF) | U `regras-diversas.spec` · E |
| RF01 | Só a coordenação ativa/inativa | `FamiliaService.alterarStatus` + tela `/familias` · RLS `familias_alterar` | U · B "voluntário não altera status" / "coordenadora inativa" |
| RF02 | 1 cesta por família por mês (`AAAA-MM`) | `EntregaRepository.inserirComTravaMensal` (transação + índice `[familia_id+mes_referencia]`) · `UNIQUE (familia_id, mes_referencia)` · gatilho recalcula o mês no servidor | U · E "fluxo completo (aprovada e bloqueada)" · B "2ª cesta bloqueada" / "mês recalculado" |
| RF02 | Família ativa e voluntário vinculados | `entrega.regras.ts › verificarElegibilidade` · gatilho `validar_entrega` · RLS `voluntario_id = auth.uid()` | U · B |
| RF02 | Data não futura | gatilho ajusta para o horário do servidor | B |
| RF02 | Sem exclusão física | sem DELETE no app · privilégio revogado · gatilho `bloquear_alteracao_historico` | B "não excluem" / "TRUNCATE negado" / "sem exclusão física" |
| RF02 | Funciona offline | idem RF01; conflito entre aparelhos vira alerta na Tela 1 | U · E |
| RF03 | Validade obrigatória | Formulário `/estoque/novo-lote` (validador) · `data_validade NOT NULL` | E "estoque FEFO" · B "validade obrigatória" |
| RF03 | Ordenação FEFO | `estoque.regras.ts › ordenarFefo` · visão `lotes_fefo` | U `estoque.regras.spec` · E · B |
| RF03 | Faixas ≤ 7 vermelho / 8–20 amarelo / > 20 verde | `calcularStatusAlerta` · função SQL `calcular_status_alerta` | U (limites 7, 8, 20, 21) · B |
| RF03 | Alertas multimodais (cor + ícone + texto) | `SeloStatusComponent` (círculo ✓, triângulo !, octógono !, círculo ✕ + texto) | E (axe) · M |
| RF03 | Baixa sem saldo negativo | `LoteRepository.aplicarBaixa` (transação) · gatilho `aplicar_movimentacao` (AFTER INSERT, bloqueio de linha) · `CHECK (quantidade_atual >= 0)` | U · E · B "baixa maior que o saldo" / "reenvio não desconta 2x" |
| RF04 | Ver turnos e confirmar em um toque | Tela 1 ("Confirmar Minha Presença") e `/escala` · `EscalaService.confirmarPresenca` | U · E |
| RF04 | Só a coordenação cria turnos | `coordenadoraGuard` em `/escala/novo-turno` · RLS `turnos_criar` | E "voluntário não acessa" · B "só a coordenação cria turnos" |
| RF04 | 1 confirmação por (data, período) | índice `[voluntario_id+data_turno+periodo]` · `UNIQUE (voluntario_id, data_turno, periodo)` | U · B |
| RF04 | Voluntário só altera a própria presença | RLS `turnos_alterar` + gatilho `proteger_turno` | B |
| RF05 | Relatório mensal | **Fora do protótipo** (adiado pela especificação 2.2) | — |

## Requisitos não funcionais

| Item | Requisito | Implementação | Verificação |
| ---- | --------- | ------------- | ----------- |
| RNF01 | Autenticação obrigatória em todas as telas | `autenticadoGuard` em todas as rotas, exceto `/login` · RLS `eh_membro()` · `revoke all from anon` | E "sem login redireciona" · B "anônimo não acessa" |
| RNF01 | Senha ≥ 8 com letras + números | `REGEX_SENHA_FORTE` (cliente e Edge Function) · Auth `password_requirements` | U `seguranca.spec` |
| RNF01 | Senha com bcrypt | Supabase Auth; o app nunca armazena senhas | M |
| RNF01 | HTTPS/TLS | Vercel + HSTS + `upgrade-insecure-requests`; `gerar-env` exige `https://` | M |
| RNF01 | JWT curto + refresh token | `jwt_expiry = 900`, rotação de refresh (config/painel); SDK renova sozinho | M |
| RNF01 | Rate limiting | `limitador-tentativas.ts` (5 erros → 30 s, dobrando até 15 min) + rate limit do Auth | U `seguranca.spec` · E "credenciais erradas" |
| RNF01 | Sair invalida sessão e limpa cache sensível | `AuthService.sair` (signOut + apaga IndexedDB/sessionStorage), alerta de pendências | U |
| RNF02 | Route Guards + RLS com `auth.uid()` e perfil | `guards.ts` · políticas RLS em todas as tabelas | E · B |
| RNF02 | Consultas parametrizadas | Somente Supabase JS SDK (PostgREST); nenhum SQL montado no cliente | M |
| RNF02 | Validação dupla | Reactive Forms (`validadores.ts`) + CHECK/UNIQUE/gatilhos | U · B |
| RNF02 | XSS: sem `bypassSecurityTrust*`, sem HTML em inputs, CSP | interpolação Angular · `semHtml` + CHECK `!~ '[<>]'` · CSP no `vercel.json` | U · B "HTML rejeitado" · E (falha se houver violação de CSP) |
| RNF02 | ErrorHandler global em português | `TratadorErrosGlobal` + `mensagemAmigavel` | U |
| RNF02 | `npm audit` | `npm run auditoria` | 0 vulnerabilidades |
| RNF02 | `service_role` nunca no frontend | Edge Function · `gerar-env` recusa chaves secretas | U/M |
| RNF03 | Android 10+/iOS 15+ | ES2022, sem APIs exclusivas; fallback de `randomUUID` (iOS 15.0–15.3) | M |
| RNF03 | TTI ≤ 2,5 s (Slow 4G, massa 150/300/80, mediana de 5) | lazy loading, Supabase sob demanda, 118 KB gzip iniciais | L: **2,3 s** |
| RNF03 | Abertura via Service Worker ≤ 0,8 s | `ngsw` com prefetch | L: **0,8 s** |
| RNF03 | Selo de sincronização na Tela 1 | `SeloConexaoComponent` | E |
| RNF04 | Toque ≥ 44 px (48–56 px recomendados), espaçamento 8–12 px | `.botao` (min 48 px), `.botao-grande` (56 px), cards ≥ 56 px, `gap-3` | E "áreas de toque" |
| RNF04 | Contraste ≥ 4,5:1 | texto secundário gray-700 sobre branco (≈ 10:1); botões #1d4ed8 com texto branco (≈ 6,7:1) | E (axe) · L 100 |
| RNF04 | Fonte ≥ 16 px (18 px na busca) | base 100% (16 px), campo de busca `text-lg` | M |
| RNF04 | Zoom 200% sem rolagem horizontal | layout fluido, `min-w-0`, `fieldset {min-width: 0}` | E "zoom de 200%" |
| RNF04 | Nada só por cor | selo multimodal em todos os status, conflitos e alertas | E (axe) · M |
| RNF04 | Label persistente, foco visível, aria-label em ícones | `<label for>` em todos os campos, contorno 3 px + halo, `app-icone [rotulo]` | E (axe) |
| RNF04 | Lighthouse Accessibility ≥ 90 | — | L: **100** |

## Blueprint das telas (seção 6)

| Elemento | Onde | Verificação |
| -------- | ---- | ----------- |
| Tela 1: título, saudação "Olá, Ana Paula Silva (Coordenadora)", botão "Sair" | `inicio-page.ts` | E |
| Tela 1: selo "Modo Offline Ativo — 2 registros aguardando sincronização" | `selo-conexao.ts` + `descreverSelo` | U · E |
| Tela 1: "Sábado, 08h às 12h — Entrega de Cestas (6 voluntários confirmados)" + "Confirmar Minha Presença" | `inicio-page.ts` | E |
| Tela 1: 3 cartões (≥ 56 px) | `inicio-page.ts` | E |
| Tela 2: "← Voltar ao Início", label "Buscar família por nome ou CPF parcial" (18 px) | `registrar-entrega-page.ts`, `cabecalho-pagina.ts` | E |
| Tela 2: Maria José (Status: Ativa) e Severina ("Já recebeu a cesta de Dezembro/2026 (dd/mm/aaaa)" — ajuste da validação; a especificação previa "Última entrega: 04/12/2026") | seed `dados-demonstracao.ts` · `registrar-entrega-page.ts` | E |
| Tela 2: "Cadastrar Nova Família" e "Confirmar Entrega de Cesta" (56 px) | `registrar-entrega-page.ts` | E |
| Tela 3: "Cesta Registrada com Sucesso" — "Maria José da Conceição — 06/12/2026 (Salvo offline)" | `resultado-entrega-page.ts` | E |
| Tela 3: "Entrega Bloqueada: família já retirou cesta neste mês" — "… já recebeu cesta em Dezembro/2026" | `resultado-entrega-page.ts` | E |
| Tela 3: FEFO Leite (4 dias, vermelho) → Feijão (15, amarelo) → Arroz (45, verde) | `painel-fefo.ts` | E |
| Tela 3: "Nova Entrega" e "Voltar ao Início" (≥ 48 px) | `resultado-entrega-page.ts` | E |

## Fora do escopo (seção 2.3) — confirmação

Nenhum módulo financeiro, envio de WhatsApp/SMS, leitor de código de barras/notas ou coleta de renda,
histórico médico, escolaridade ou endereço completo foi implementado. O cadastro guarda apenas: nome do
responsável, CPF mascarado + hash, telefone (opcional), bairro de referência e quantidade de moradores.
