# Implantação — Supabase + Vercel (planos gratuitos)

Tempo estimado: 20–30 minutos. Tudo abaixo depende das **suas** contas, por isso não foi executado
automaticamente. Até concluir estes passos, o app funciona em **Modo Demonstração** (100% local).

> **Regra de ouro:** o frontend só conhece `SUPABASE_URL` e `SUPABASE_ANON_KEY` (chave pública).
> A chave `service_role` / `sb_secret_...` **nunca** vai para a Vercel, para o código ou para o Git — o build
> (`scripts/gerar-env.mjs`) é abortado se alguém tentar usá-la.

---

## 1. Projeto no Supabase

1. Em <https://supabase.com/dashboard> crie um projeto (região **South America (São Paulo)**, mais próxima de João Pessoa).
2. Guarde em local seguro a senha do banco.

### 1.1 Banco de dados (tabelas, constraints, RLS, gatilhos)

**Opção A — painel:** *SQL Editor → New query*, cole o conteúdo de
`supabase/migrations/20261206000000_esquema_inicial.sql` e clique em **Run**.

**Opção B — Supabase CLI:**

```bash
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push
```

> Antes de aplicar, você pode validar a migração localmente (requer Docker):
> `bash scripts/testar-banco.sh` → 32 verificações de RLS, trava mensal, FEFO e histórico imutável.

### 1.2 Autenticação (Authentication → Sign In / Providers e → Settings)

| Ajuste                                       | Valor                                  | Por quê (RNF01)                        |
| -------------------------------------------- | -------------------------------------- | -------------------------------------- |
| *Allow new users to sign up*                 | **Desligado**                          | Contas só criadas pela coordenação     |
| *Allow anonymous sign-ins*                   | **Desligado**                          | Sem acesso anônimo                     |
| *Confirm email*                              | Desligado (contas criadas já confirmadas) | Voluntários sem e-mail ativo        |
| *Minimum password length*                    | **8**                                  | Senha mínima                           |
| *Password requirements*                      | **Letters and digits**                 | Letras + números                       |
| *JWT expiry* (Settings → JWT Keys)           | **900** segundos (15 min)              | JWT de curta duração                   |
| *Detect and revoke compromised refresh tokens* | **Ligado**                           | Rotação de refresh token               |
| *Rate limits* (Authentication → Rate Limits) | Sign-in: **30 / 5 min por IP**         | Força bruta (o app também bloqueia após 5 erros) |

O arquivo `supabase/config.toml` traz os mesmos valores para o ambiente local da CLI.

### 1.3 Edge Function de cadastro de voluntários

A criação de contas exige a chave `service_role`, por isso roda no servidor:

```bash
npx supabase functions deploy convidar-voluntario
npx supabase secrets set ORIGEM_PERMITIDA=https://SEU-APP.vercel.app
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` já existem automaticamente dentro das Edge
Functions — não é preciso configurá-las. A função confere se quem chama é uma coordenadora ativa antes de criar a conta.

> Projetos novos usam chaves JWT assimétricas (ECC). Por isso a opção **Verify JWT with legacy secret** da função
> fica **desligada** (*Edge Functions → convidar-voluntario → Settings*): a verificação é feita dentro da função
> com `auth.getUser()`. Também é possível publicar a função pelo painel (*Edge Functions → Deploy a new function →
> Via Editor*), colando o conteúdo de `supabase/functions/convidar-voluntario/index.ts`.

### 1.4 Primeira coordenadora

1. *Authentication → Users → Add user → Create new user*: e-mail e senha forte, marque **Auto Confirm User**.
2. No *SQL Editor*:

```sql
update public.voluntarios
   set perfil_acesso = 'coordenadora', nome_completo = 'Ana Paula Silva'
 where id = (select id from auth.users where email = 'email-da-coordenadora@exemplo.org');
```

Depois disso, a coordenadora cadastra os demais voluntários pelo próprio app (**Mais opções → Voluntários**).

### 1.5 (Opcional) Dados fictícios / massa de desempenho

Somente no seu computador (a chave secreta fica no terminal, nunca em arquivo versionado):

```bash
SUPABASE_URL=https://SEU-PROJETO.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node scripts/semear-supabase.mjs
# + massa do teste de desempenho (150 famílias, 300 entregas, 80 lotes):
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/semear-supabase.mjs --desempenho
```

Cria as contas de demonstração (`ana.paula@maosunidas.example` / `MaosUnidas2026` e
`carlos.eduardo@maosunidas.example` / `Voluntario2026`). **Não use essas contas em produção real** — troque as
senhas ou exclua-as antes do piloto.

---

## 2. Deploy na Vercel

1. Envie o projeto para um repositório Git (GitHub/GitLab). O `.gitignore` já exclui `.env` e
   `src/environments/env.generated.ts`.
2. Em <https://vercel.com/new> importe o repositório. A Vercel lê o `vercel.json`:
   - *Build Command:* `npm run build` (gera o arquivo de ambiente e compila)
   - *Output Directory:* `dist/maos-unidas-gestao/browser`
3. *Settings → Environment Variables* (Production e Preview):
   - `SUPABASE_URL` = `https://SEU-PROJETO.supabase.co`
   - `SUPABASE_ANON_KEY` = chave **anon** (JWT) ou **publishable** (`sb_publishable_...`) — *Project Settings → API Keys*
4. *Deploy*. Ao abrir o site, a tela de login não mostra mais os botões de demonstração (modo nuvem ativo).

Cabeçalhos de segurança aplicados pelo `vercel.json`: CSP restritiva (`script-src 'self'`, `connect-src` só
para `*.supabase.co`), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP.
Se usar domínio próprio no Supabase, acrescente-o ao `connect-src` do `vercel.json`.

### Domínio na configuração de Auth

Em *Authentication → URL Configuration* defina **Site URL** = `https://SEU-APP.vercel.app`.

---

## 3. Instalação nos celulares (PWA)

- **Android (Chrome):** abrir o site → menu ⋮ → **Instalar app** / **Adicionar à tela inicial**.
- **iPhone (Safari):** abrir o site → botão Compartilhar → **Adicionar à Tela de Início**.

Faça o **primeiro login com internet** em cada aparelho: a partir daí o app abre e registra entregas offline
por até 14 dias, sincronizando sozinho quando a rede voltar.

## 4. Checklist do dia do mutirão (especificação 5.2)

- [ ] Todos os aparelhos fizeram login com internet nos últimos dias.
- [ ] Na Tela 1, o selo mostra **"Tudo sincronizado"** antes de começar.
- [ ] Cada aparelho atende uma **bancada/fila separada** (reduz conflito de entrega dupla offline).
- [ ] Ao final, conectar à internet e conferir o selo até zerar as pendências.
- [ ] Conflitos (entregas duplicadas entre aparelhos) aparecem em vermelho na Tela 1 da coordenação.

## 5. Manutenção

- `npm run auditoria` periodicamente (OWASP A06).
- Plano gratuito do Supabase pausa projetos sem uso por 7 dias: um login semanal da coordenação mantém o projeto ativo.
- Backup: *Database → Backups* (plano gratuito) ou `npx supabase db dump` mensal.
