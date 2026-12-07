-- =============================================================================
-- Mãos Unidas Gestão — esquema inicial (PostgreSQL / Supabase)
--
-- Princípios:
--  * Chaves primárias UUID v4 geradas no CLIENTE (criação offline sem colisão).
--  * Validação dupla: formulários no app + constraints aqui (OWASP A03).
--  * Row Level Security em TODAS as tabelas, validando auth.uid() e perfil (OWASP A01).
--  * Sem exclusão física de entregas e movimentações (prestação de contas).
--  * Minimização de dados (LGPD): CPF só mascarado + hash; sem endereço completo/renda/saúde.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- VOLUNTÁRIOS (perfil de acesso vinculado ao Supabase Auth; senha fica no Auth/bcrypt)
-- -----------------------------------------------------------------------------
create table public.voluntarios (
  id            uuid primary key references auth.users (id) on delete cascade,
  nome_completo text not null
                check (char_length(btrim(nome_completo)) between 3 and 120 and nome_completo !~ '[<>]'),
  perfil_acesso text not null default 'voluntario'
                check (perfil_acesso in ('coordenadora', 'voluntario')),
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.voluntarios is 'Perfil dos usuários (1:1 com auth.users). Senhas ficam exclusivamente no Supabase Auth (bcrypt).';

-- -----------------------------------------------------------------------------
-- Funções auxiliares de autorização (usadas nas políticas RLS)
-- -----------------------------------------------------------------------------
create or replace function public.eh_membro()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.voluntarios v where v.id = auth.uid() and v.ativo);
$$;

create or replace function public.eh_coordenadora()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.voluntarios v
    where v.id = auth.uid() and v.ativo and v.perfil_acesso = 'coordenadora'
  );
$$;

revoke all on function public.eh_membro() from public, anon;
revoke all on function public.eh_coordenadora() from public, anon;
grant execute on function public.eh_membro() to authenticated;
grant execute on function public.eh_coordenadora() to authenticated;

-- -----------------------------------------------------------------------------
-- FAMÍLIAS (RF01 — cadastro único)
-- -----------------------------------------------------------------------------
create table public.familias (
  id                 uuid primary key,
  nome_responsavel   text not null
                     check (char_length(btrim(nome_responsavel)) between 3 and 120 and nome_responsavel !~ '[<>]'),
  -- CPF mascarado para exibição (ex.: ***.482.914-**). O número completo NUNCA é armazenado.
  documento_cpf      text not null check (documento_cpf ~ '^\*\*\*\.[0-9]{3}\.[0-9]{3}-\*\*$'),
  -- Hash PBKDF2-SHA256 do CPF completo: garante a unicidade sem guardar o número.
  documento_cpf_hash text not null unique check (documento_cpf_hash ~ '^[0-9a-f]{64}$'),
  telefone_contato   text check (telefone_contato is null or telefone_contato ~ '^\([0-9]{2}\) [0-9]{4,5}-[0-9]{4}$'),
  bairro_referencia  text not null
                     check (char_length(btrim(bairro_referencia)) between 2 and 80 and bairro_referencia !~ '[<>]'),
  qtd_moradores      integer not null check (qtd_moradores >= 1 and qtd_moradores <= 30),
  status             text not null default 'ativo' check (status in ('ativo', 'inativo')),
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now(),
  sincronizado       boolean not null default true,
  criado_por         uuid references public.voluntarios (id) on delete set null default auth.uid()
);

create index familias_nome_idx on public.familias (lower(nome_responsavel));

comment on column public.familias.documento_cpf_hash is 'PBKDF2-SHA256 (100 mil iterações) do CPF — chave de unicidade.';

-- -----------------------------------------------------------------------------
-- ENTREGAS DE CESTAS (RF02 — trava mensal)
-- -----------------------------------------------------------------------------
create table public.entregas_cestas (
  id             uuid primary key,
  familia_id     uuid not null references public.familias (id) on delete restrict,
  voluntario_id  uuid not null references public.voluntarios (id) on delete restrict,
  data_entrega   timestamptz not null,
  mes_referencia text not null check (mes_referencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  observacao     text check (observacao is null or (char_length(observacao) <= 280 and observacao !~ '[<>]')),
  sincronizado   boolean not null default true,
  registrado_em  timestamptz not null default now(),
  -- No máximo 1 cesta por família por mês.
  constraint entregas_uma_por_familia_mes unique (familia_id, mes_referencia)
);

create index entregas_data_idx on public.entregas_cestas (data_entrega);

-- Valida e normaliza a entrega (o mês é recalculado no servidor: o cliente não burla a trava).
create or replace function public.validar_entrega()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Nunca grava data futura. Relógio do celular adiantado não pode fazer a entrega se perder:
  -- a data é ajustada para o horário do servidor e o mês é recalculado a partir dela.
  if new.data_entrega > now() then
    new.data_entrega := now();
  end if;
  new.mes_referencia := to_char(new.data_entrega at time zone 'America/Fortaleza', 'YYYY-MM');
  new.sincronizado := true;

  -- Reenvio do mesmo registro (resposta perdida na rede): deixa o ON CONFLICT (id) DO NOTHING tratar.
  if exists (select 1 from public.entregas_cestas e where e.id = new.id) then
    return new;
  end if;

  if not exists (select 1 from public.familias f where f.id = new.familia_id and f.status = 'ativo') then
    raise exception 'ENTREGA_FAMILIA_INATIVA' using errcode = 'P0001',
      hint = 'A família está inativa ou não existe.';
  end if;

  return new;
end;
$$;

create trigger entregas_validar
  before insert on public.entregas_cestas
  for each row execute function public.validar_entrega();

-- Sem alteração nem exclusão física (histórico íntegro para prestação de contas).
create or replace function public.bloquear_alteracao_historico()
returns trigger
language plpgsql
as $$
begin
  raise exception 'HISTORICO_IMUTAVEL: registros de % não podem ser alterados ou excluídos', tg_table_name
    using errcode = 'P0001';
end;
$$;

create trigger entregas_sem_alteracao
  before update or delete on public.entregas_cestas
  for each row execute function public.bloquear_alteracao_historico();

-- -----------------------------------------------------------------------------
-- ESTOQUE (RF03 — lotes com validade obrigatória e FEFO)
-- -----------------------------------------------------------------------------
create table public.lotes_estoque (
  id               uuid primary key,
  nome_item        text not null check (char_length(btrim(nome_item)) between 2 and 80 and nome_item !~ '[<>]'),
  categoria        text not null check (categoria in ('graos', 'enlatados', 'pereciveis', 'higiene', 'outros')),
  quantidade_atual integer not null check (quantidade_atual >= 0),
  unidade_medida   text not null check (unidade_medida in ('kg', 'un', 'litro', 'pacote')),
  data_validade    date not null,
  data_entrada     date not null,
  status_alerta    text not null default 'verde' check (status_alerta in ('verde', 'amarelo', 'vermelho')),
  sincronizado     boolean not null default true,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  criado_por       uuid references public.voluntarios (id) on delete set null default auth.uid(),
  constraint lotes_validade_apos_entrada check (data_validade >= data_entrada)
);

create index lotes_fefo_idx on public.lotes_estoque (data_validade) where quantidade_atual > 0;

-- Faixas FEFO: vermelho ≤ 7 dias | amarelo 8–20 dias | verde > 20 dias.
create or replace function public.calcular_status_alerta(p_validade date, p_hoje date default current_date)
returns text
language sql
immutable
as $$
  select case
    when p_validade - p_hoje <= 7 then 'vermelho'
    when p_validade - p_hoje <= 20 then 'amarelo'
    else 'verde'
  end;
$$;

create or replace function public.atualizar_lote()
returns trigger
language plpgsql
as $$
begin
  new.status_alerta := public.calcular_status_alerta(new.data_validade, (now() at time zone 'America/Fortaleza')::date);
  new.atualizado_em := now();
  new.sincronizado := true;
  return new;
end;
$$;

create trigger lotes_atualizar
  before insert or update on public.lotes_estoque
  for each row execute function public.atualizar_lote();

-- Visão FEFO com o status sempre calculado para "hoje" (security_invoker respeita a RLS).
create view public.lotes_fefo
with (security_invoker = true)
as
  select l.*,
         l.data_validade - (now() at time zone 'America/Fortaleza')::date as dias_para_vencer,
         public.calcular_status_alerta(l.data_validade, (now() at time zone 'America/Fortaleza')::date) as status_atual
  from public.lotes_estoque l
  where l.quantidade_atual > 0
  order by l.data_validade asc, l.data_entrada asc;

-- Baixas registradas como movimentações (sem conflito de saldo entre aparelhos offline).
create table public.movimentacoes_estoque (
  id            uuid primary key,
  lote_id       uuid not null references public.lotes_estoque (id) on delete restrict,
  quantidade    integer not null check (quantidade > 0),
  motivo        text not null check (motivo in ('distribuicao', 'descarte_vencido', 'ajuste')),
  voluntario_id uuid not null references public.voluntarios (id) on delete restrict,
  criado_em     timestamptz not null,
  sincronizado  boolean not null default true,
  registrado_em timestamptz not null default now()
);

create index movimentacoes_lote_idx on public.movimentacoes_estoque (lote_id);

-- Aplica a baixa no saldo do lote de forma atômica (bloqueio de linha).
-- AFTER INSERT de propósito: só dispara para linhas realmente inseridas. Um reenvio da mesma
-- movimentação (INSERT ... ON CONFLICT (id) DO NOTHING) não desconta o saldo duas vezes.
create or replace function public.aplicar_movimentacao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_saldo integer;
begin
  select quantidade_atual into v_saldo from public.lotes_estoque where id = new.lote_id for update;
  if v_saldo is null then
    raise exception 'LOTE_INEXISTENTE' using errcode = 'P0001';
  end if;
  if v_saldo < new.quantidade then
    raise exception 'ESTOQUE_INSUFICIENTE' using errcode = 'P0001',
      hint = format('Saldo atual: %s', v_saldo);
  end if;
  update public.lotes_estoque set quantidade_atual = quantidade_atual - new.quantidade where id = new.lote_id;
  return null;
end;
$$;

create trigger movimentacoes_aplicar
  after insert on public.movimentacoes_estoque
  for each row execute function public.aplicar_movimentacao();

create trigger movimentacoes_sem_alteracao
  before update or delete on public.movimentacoes_estoque
  for each row execute function public.bloquear_alteracao_historico();

-- -----------------------------------------------------------------------------
-- ESCALA DE VOLUNTÁRIOS (RF04)
-- -----------------------------------------------------------------------------
create table public.voluntarios_turnos (
  id                   uuid primary key,
  voluntario_id        uuid not null references public.voluntarios (id) on delete cascade,
  data_turno           date not null,
  periodo              text not null check (periodo in ('manha', 'tarde')),
  funcao_alocada       text not null check (funcao_alocada in ('triagem_estoque', 'entrega_cestas')),
  confirmacao_presenca text not null default 'pendente'
                       check (confirmacao_presenca in ('confirmado', 'pendente', 'ausente')),
  atualizado_em        timestamptz not null default now(),
  sincronizado         boolean not null default true,
  criado_por           uuid references public.voluntarios (id) on delete set null default auth.uid(),
  -- Cada voluntário tem apenas 1 alocação/confirmação por (data, período).
  constraint turno_unico_por_periodo unique (voluntario_id, data_turno, periodo)
);

create index turnos_data_idx on public.voluntarios_turnos (data_turno);

-- Voluntário comum só pode alterar a própria confirmação de presença.
create or replace function public.proteger_turno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.eh_coordenadora() and (
       new.voluntario_id  is distinct from old.voluntario_id or
       new.data_turno     is distinct from old.data_turno or
       new.periodo        is distinct from old.periodo or
       new.funcao_alocada is distinct from old.funcao_alocada or
       new.criado_por     is distinct from old.criado_por
     ) then
    raise exception 'TURNO_SOMENTE_PRESENCA' using errcode = '42501',
      hint = 'Voluntários só podem confirmar ou recusar a própria presença.';
  end if;
  return new;
end;
$$;

create trigger turnos_proteger
  before update on public.voluntarios_turnos
  for each row execute function public.proteger_turno();

-- -----------------------------------------------------------------------------
-- "Última escrita vence" para edições concorrentes offline (famílias e turnos).
-- -----------------------------------------------------------------------------
create or replace function public.ultima_escrita_vence()
returns trigger
language plpgsql
as $$
begin
  if new.atualizado_em < old.atualizado_em then
    return null; -- alteração mais antiga que a da nuvem: descartada
  end if;
  new.sincronizado := true;
  return new;
end;
$$;

create trigger familias_lww
  before update on public.familias
  for each row execute function public.ultima_escrita_vence();

create trigger turnos_lww
  before update on public.voluntarios_turnos
  for each row execute function public.ultima_escrita_vence();

create or replace function public.tocar_atualizado_em()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger voluntarios_tocar
  before update on public.voluntarios
  for each row execute function public.tocar_atualizado_em();

-- -----------------------------------------------------------------------------
-- Novo usuário no Supabase Auth → perfil em public.voluntarios.
-- O perfil vem de raw_app_meta_data (só a chave service_role altera).
-- -----------------------------------------------------------------------------
create or replace function public.criar_perfil_voluntario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text := regexp_replace(coalesce(new.raw_user_meta_data ->> 'nome_completo', ''), '[<>]', '', 'g');
  v_perfil text := coalesce(new.raw_app_meta_data ->> 'perfil_acesso', 'voluntario');
begin
  if char_length(btrim(v_nome)) < 3 then
    v_nome := 'Voluntário sem nome';
  end if;
  if v_perfil not in ('coordenadora', 'voluntario') then
    v_perfil := 'voluntario';
  end if;
  insert into public.voluntarios (id, nome_completo, perfil_acesso)
  values (new.id, left(btrim(v_nome), 120), v_perfil)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil_voluntario();

-- =============================================================================
-- ROW LEVEL SECURITY (OWASP A01) — nada é acessível sem autenticação.
-- =============================================================================
alter table public.voluntarios           enable row level security;
alter table public.familias              enable row level security;
alter table public.entregas_cestas       enable row level security;
alter table public.lotes_estoque         enable row level security;
alter table public.movimentacoes_estoque enable row level security;
alter table public.voluntarios_turnos    enable row level security;

-- O Supabase concede ALL (inclusive DELETE e TRUNCATE, que ignora RLS) a anon/authenticated por padrão.
-- Zera tudo e concede só o necessário: nenhum acesso anônimo e nenhum DELETE em histórico.
revoke all on public.voluntarios, public.familias, public.entregas_cestas, public.lotes_estoque,
              public.movimentacoes_estoque, public.voluntarios_turnos, public.lotes_fefo
  from anon, authenticated;
revoke all on function public.calcular_status_alerta(date, date) from public, anon;
grant execute on function public.calcular_status_alerta(date, date) to authenticated;

grant select, insert, update on public.voluntarios to authenticated;
grant select, insert, update on public.familias to authenticated;
grant select, insert on public.entregas_cestas to authenticated;
grant select, insert, update on public.lotes_estoque to authenticated;
grant select, insert on public.movimentacoes_estoque to authenticated;
grant select, insert, update, delete on public.voluntarios_turnos to authenticated;
grant select on public.lotes_fefo to authenticated;

-- Voluntários
create policy voluntarios_ler on public.voluntarios
  for select to authenticated using (public.eh_membro());
create policy voluntarios_criar on public.voluntarios
  for insert to authenticated with check (public.eh_coordenadora());
create policy voluntarios_alterar on public.voluntarios
  for update to authenticated using (public.eh_coordenadora()) with check (public.eh_coordenadora());

-- Famílias: qualquer membro cadastra; só a coordenação ativa/inativa.
create policy familias_ler on public.familias
  for select to authenticated using (public.eh_membro());
create policy familias_criar on public.familias
  for insert to authenticated with check (public.eh_membro() and (status = 'ativo' or public.eh_coordenadora()));
create policy familias_alterar on public.familias
  for update to authenticated using (public.eh_coordenadora()) with check (public.eh_coordenadora());

-- Entregas: registradas em nome do próprio voluntário autenticado; sem update/delete.
create policy entregas_ler on public.entregas_cestas
  for select to authenticated using (public.eh_membro());
create policy entregas_criar on public.entregas_cestas
  for insert to authenticated with check (public.eh_membro() and voluntario_id = auth.uid());

-- Lotes: membros cadastram; correções só pela coordenação (baixas via movimentações).
create policy lotes_ler on public.lotes_estoque
  for select to authenticated using (public.eh_membro());
create policy lotes_criar on public.lotes_estoque
  for insert to authenticated with check (public.eh_membro());
create policy lotes_alterar on public.lotes_estoque
  for update to authenticated using (public.eh_coordenadora()) with check (public.eh_coordenadora());

-- Movimentações
create policy movimentacoes_ler on public.movimentacoes_estoque
  for select to authenticated using (public.eh_membro());
create policy movimentacoes_criar on public.movimentacoes_estoque
  for insert to authenticated with check (public.eh_membro() and voluntario_id = auth.uid());

-- Turnos: coordenação cria/remove; voluntário confirma a própria presença.
create policy turnos_ler on public.voluntarios_turnos
  for select to authenticated using (public.eh_membro());
create policy turnos_criar on public.voluntarios_turnos
  for insert to authenticated with check (public.eh_coordenadora());
create policy turnos_alterar on public.voluntarios_turnos
  for update to authenticated
  using (public.eh_coordenadora() or (public.eh_membro() and voluntario_id = auth.uid()))
  with check (public.eh_coordenadora() or (public.eh_membro() and voluntario_id = auth.uid()));
create policy turnos_remover on public.voluntarios_turnos
  for delete to authenticated using (public.eh_coordenadora());
