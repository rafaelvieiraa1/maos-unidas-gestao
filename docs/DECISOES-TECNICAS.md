# Decisões técnicas e ajustes em relação à especificação

A especificação foi seguida integralmente. Onde ela deixava margem, ou onde segui-la ao pé da letra
causaria um defeito, a decisão tomada está registrada abaixo com o motivo.

## 1. Versões

| Especificação          | Usado                  | Motivo                                                                  |
| ---------------------- | ---------------------- | ----------------------------------------------------------------------- |
| Angular 19+            | **Angular 22**         | Versão estável atual (atende "19+"); zoneless e signals reduzem o JS inicial |
| TypeScript 5.6+        | TypeScript 6           | Exigido pelo Angular 22                                                  |
| Tailwind 3.4+ ou 4.0+  | **Tailwind 4**         | Opção prevista; CSS final ≈ 5 KB gzip                                    |
| `@angular/pwa`         | `@angular/service-worker` configurado manualmente | Mesmo resultado (`ngsw-config.json` + manifest), sem o esquemático |
| Dexie 4, supabase-js 2.45+ | Dexie 4, supabase-js 2.x atual | —                                                                 |

## 2. Modelo de dados

**2.1 `voluntarios` separado de `voluntarios_turnos`.** A seção 4.4 descreve uma tabela única
`voluntarios_turnos` com `id` = `auth.users.id` **e** dados de turno (`data_turno`, `periodo`...). Com o `id`
sendo o usuário, cada pessoa só poderia ter **um** turno na vida. A tabela foi normalizada:

- `voluntarios` (id = `auth.users.id`, `nome_completo`, `perfil_acesso`, `ativo`)
- `voluntarios_turnos` (id próprio, `voluntario_id` → `voluntarios`, `data_turno`, `periodo`, `funcao_alocada`,
  `confirmacao_presenca`) com `UNIQUE (voluntario_id, data_turno, periodo)` — exatamente a regra "1 confirmação
  ativa por (data_turno, periodo)".

Por consequência, `entregas_cestas.voluntario_id` referencia `voluntarios.id` (a especificação dizia
`voluntarios_turnos.id`).

**2.2 CPF: coluna de hash além da máscara.** A especificação pede `documento_cpf` UNIQUE "armazenado como
hash/parcial mascarado". Só a máscara (`***.482.914-**`) não serve como chave única: CPFs diferentes podem ter os
mesmos 6 dígitos do meio. Ficou assim:

- `documento_cpf` = máscara para exibição (CHECK impede gravar o número completo);
- `documento_cpf_hash` = PBKDF2-SHA256 (100 mil iterações, calculado no aparelho, funciona offline) com **UNIQUE**.

O número completo nunca sai do formulário: não é salvo no IndexedDB nem enviado à nuvem (LGPD: minimização).

**2.3 `movimentacoes_estoque`.** A especificação pede "cadastro e baixa de lotes". Gravar o saldo final faria um
aparelho offline apagar a baixa feito por outro. Cada baixa vira uma movimentação (distribuição, descarte por
vencimento ou ajuste) aplicada pelo banco com bloqueio de linha — sem saldo negativo e com histórico de descartes
(Meta 12.3). O gatilho é `AFTER INSERT` para que um reenvio da mesma movimentação não desconte duas vezes.

**2.4 Colunas extras.** `lotes_estoque.criado_em/atualizado_em`, `voluntarios_turnos.atualizado_em` (necessárias
para "última escrita vence") e `criado_por`/`registrado_em` (auditoria). Todas com valor padrão no banco.

**2.5 `sincronizado` no servidor.** Mantido nas tabelas por fidelidade ao modelo, sempre `true` na nuvem. No
IndexedDB ele controla a fila de envio.

**2.6 `data_entrega` futura.** A regra "não pode ser futura" é garantida ajustando a data para o horário do
servidor, em vez de rejeitar. Um celular com relógio adiantado não perde a entrega, e o mês é recalculado a partir
da data corrigida, o que mantém a trava mensal.

**2.7 Limites de sanidade.** `qtd_moradores` entre 1 e 30; textos com tamanho máximo e sem `<`/`>`; observação
até 280 caracteres.

## 3. Regras de negócio

- **Mês de referência no fuso `America/Fortaleza`** (UTC−3, sem horário de verão, o mesmo de João Pessoa). O
  servidor recalcula, então o cliente não tem como burlar a trava.
- **Escala:** a equipe de um turno é considerada **"Falta de equipe" com menos de 3 confirmados** e
  **"Equipe acima do necessário" com mais de 8**. A especificação não fixava números, e esses limites (para
  ≈ 120 famílias) podem ser alterados em `escala.regras.ts`.
- **Card da Tela 1:** mostra o turno do dia, ou o próximo turno quando não há turno hoje ("Escala do Dia" /
  "Próximo Turno"). Se o usuário está escalado, o botão confirma a presença dele. Se não está, o card informa
  "Você não está escalado(a) neste turno".
- **Família inativa** não recebe cesta: aparece na Tela 2 com o aviso "Cadastro inativo" e a entrega é bloqueada no app e no banco.

## 4. Sincronização e conflitos

Descritos em [ARQUITETURA.md §3](ARQUITETURA.md#3-motor-de-sincronização). Em resumo: envio em ordem de
chaves estrangeiras, reenvio idempotente (`ON CONFLICT (id) DO NOTHING`), unificação de famílias duplicadas por
hash, entrega duplicada entre aparelhos marcada como conflito para a coordenação, "última escrita vence" por
`atualizado_em`.

## 5. Autenticação

- **Sem cadastro aberto.** A coordenação cria as contas pela tela *Voluntários* (Edge Function com `service_role`
  no servidor). Atende a "apenas coordenadora" e evita que estranhos criem contas.
- **Login offline por até 14 dias** após o último acesso online, porque mutirões acontecem sem internet. Depois
  disso é preciso entrar com rede de novo.
- **Troca de usuário bloqueada** quando o aparelho tem registros pendentes de outra pessoa. Assim nada é perdido
  e nenhum registro é enviado em nome errado.
- **Limitador local** de tentativas além do rate limit do Supabase Auth: 5 erros → 30 s, dobrando até 15 min.

## 6. Modo Demonstração

Sem `SUPABASE_URL`/`SUPABASE_ANON_KEY` o app roda 100% no aparelho, com as contas e os dados fictícios da
especificação (seção 6). Isso permite avaliar o protótipo sem criar contas na nuvem. Os dados da demonstração
são calculados em relação à data de hoje ("Vence em 4 dias", "Última entrega" há 2 dias, "Sábado" = próximo
sábado), então o protótipo continua coerente em qualquer data.

Além do turno da manhã exigido pelo blueprint, o seed tem um turno de **tarde (Triagem de Estoque)** com só 1
confirmado. Ele demonstra o alerta multimodal de "Falta de equipe".

## 7. Segurança da hospedagem

- **CSP** sem `unsafe-inline` em scripts. Para isso foram desligados o *critical CSS inlining* (gera um
  `onload` inline) e o *subresource integrity* do Angular (gera um `importmap` inline). O teste E2E falha se
  aparecer qualquer violação de CSP no console.
- `style-src 'unsafe-inline'` é mantido porque o Angular aplica estilos de componentes em `<style>`. Isso não
  permite execução de script.

## 8. Acessibilidade

- Diálogos próprios (sem `alert/confirm`) com foco preso, `Esc` e devolução do foco.
- Foco vai para o título (`h1`) a cada navegação, com link "Pular para o conteúdo".
- Ícones geométricos distintos por gravidade (círculo ✓, triângulo !, octógono !, círculo ✕), para não depender
  da cor nem para daltônicos.
- `prefers-reduced-motion` respeitado.
