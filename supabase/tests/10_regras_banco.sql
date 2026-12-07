-- Testes das regras do banco (RLS, trava mensal, FEFO, histórico imutável).
-- Rode com: bash scripts/testar-banco.sh  (PostgreSQL 16 em Docker + stubs do Supabase)
\set ON_ERROR_STOP on

-- Usuários (o gatilho cria os perfis em public.voluntarios).
insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values
  ('6f1c2a8e-4b7d-4c1e-9a2f-0d3b5e7a9c11', 'ana@x.org', '{"nome_completo":"Ana Paula Silva"}', '{"perfil_acesso":"coordenadora"}'),
  ('2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', 'carlos@x.org', '{"nome_completo":"Carlos Eduardo"}', '{}'),
  ('99999999-9999-4999-8999-999999999999', 'hacker@x.org', '{"nome_completo":"<script>"}', '{"perfil_acesso":"admin"}');

do $$ begin
  assert (select perfil_acesso from public.voluntarios where id = '6f1c2a8e-4b7d-4c1e-9a2f-0d3b5e7a9c11') = 'coordenadora';
  assert (select perfil_acesso from public.voluntarios where id = '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42') = 'voluntario';
  assert (select perfil_acesso from public.voluntarios where id = '99999999-9999-4999-8999-999999999999') = 'voluntario', 'perfil inválido vira voluntario';
  assert (select nome_completo from public.voluntarios where id = '99999999-9999-4999-8999-999999999999') !~ '[<>]', 'tags removidas';
  raise notice 'OK  perfis criados pelo gatilho de auth.users';
end $$;
update public.voluntarios set ativo = false where id = '99999999-9999-4999-8999-999999999999';

-- ---------------------------------------------------------------- Anônimo: nenhum acesso
set role anon;
do $$ begin
  perform 1 from public.familias;
  raise exception 'FALHOU: anon leu familias';
exception when insufficient_privilege then raise notice 'OK  anônimo não acessa familias';
end $$;
reset role;

-- ---------------------------------------------------------------- Voluntário (Carlos)
set role authenticated;
select set_config('request.jwt.claim.sub', '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', false);

insert into public.familias (id, nome_responsavel, documento_cpf, documento_cpf_hash, bairro_referencia, qtd_moradores)
values ('0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31', 'Maria José da Conceição', '***.482.914-**', repeat('a', 64), 'Mangabeira IV', 4);
do $$ begin raise notice 'OK  voluntário cadastra família'; end $$;

do $$ begin
  insert into public.familias (id, nome_responsavel, documento_cpf, documento_cpf_hash, bairro_referencia, qtd_moradores)
  values (gen_random_uuid(), 'Outra Pessoa', '***.482.914-**', repeat('a', 64), 'Bancários', 2);
  raise exception 'FALHOU: CPF duplicado aceito';
exception when unique_violation then raise notice 'OK  CPF (hash) duplicado bloqueado';
end $$;

do $$ begin
  insert into public.familias (id, nome_responsavel, documento_cpf, documento_cpf_hash, bairro_referencia, qtd_moradores)
  values (gen_random_uuid(), '<img src=x>', '***.111.222-**', repeat('b', 64), 'Bancários', 2);
  raise exception 'FALHOU: HTML aceito';
exception when check_violation then raise notice 'OK  HTML rejeitado por constraint';
end $$;

do $$ begin
  insert into public.familias (id, nome_responsavel, documento_cpf, documento_cpf_hash, bairro_referencia, qtd_moradores)
  values (gen_random_uuid(), 'CPF Completo', '123.482.914-46', repeat('c', 64), 'Bancários', 2);
  raise exception 'FALHOU: CPF completo aceito';
exception when check_violation then raise notice 'OK  CPF completo (não mascarado) rejeitado';
end $$;

do $$ begin
  insert into public.familias (id, nome_responsavel, documento_cpf, documento_cpf_hash, bairro_referencia, qtd_moradores)
  values (gen_random_uuid(), 'Zero Moradores', '***.333.444-**', repeat('d', 64), 'Bancários', 0);
  raise exception 'FALHOU: 0 moradores aceito';
exception when check_violation then raise notice 'OK  qtd_moradores >= 1';
end $$;

-- Reenvio idempotente da sincronização (upsert ... on conflict do nothing) não gera erro.
insert into public.familias (id, nome_responsavel, documento_cpf, documento_cpf_hash, bairro_referencia, qtd_moradores)
values ('0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31', 'Maria José da Conceição', '***.482.914-**', repeat('a', 64), 'Mangabeira IV', 4)
on conflict (id) do nothing;
do $$ begin raise notice 'OK  reenvio idempotente (on conflict do nothing) aceito para voluntário'; end $$;

-- Voluntário não inativa família (RLS: update só coordenação) → 0 linhas afetadas.
update public.familias set status = 'inativo', atualizado_em = now() where id = '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31';
do $$ begin
  assert (select status from public.familias where id = '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31') = 'ativo';
  raise notice 'OK  voluntário não altera status de família';
end $$;

-- Trava mensal: 1ª entrega aceita (mês recalculado no servidor), 2ª bloqueada.
insert into public.entregas_cestas (id, familia_id, voluntario_id, data_entrega, mes_referencia)
values ('7a9c1e3f-5b7d-4f9a-8c1e-5b7d9f1a3c51', '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31',
        '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', now(), '1999-01');
do $$ begin
  assert (select mes_referencia from public.entregas_cestas where id = '7a9c1e3f-5b7d-4f9a-8c1e-5b7d9f1a3c51')
         = to_char(now() at time zone 'America/Fortaleza', 'YYYY-MM'), 'mês recalculado';
  raise notice 'OK  mes_referencia recalculado no servidor (cliente não burla a trava)';
end $$;

do $$ begin
  insert into public.entregas_cestas (id, familia_id, voluntario_id, data_entrega, mes_referencia)
  values (gen_random_uuid(), '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31', '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', now(), 'x');
  raise exception 'FALHOU: 2ª cesta no mês aceita';
exception when unique_violation then raise notice 'OK  2ª cesta no mesmo mês bloqueada (UNIQUE familia_id+mes_referencia)';
end $$;

-- Celular com relógio adiantado: a data é ajustada para o horário do servidor (nunca fica futura).
insert into public.familias (id, nome_responsavel, documento_cpf, documento_cpf_hash, bairro_referencia, qtd_moradores)
values ('1d8f0b2c-4e6a-4b8d-8f2c-4e6a8b0d2f32', 'Severina Oliveira Santos', '***.719.302-**', repeat('e', 64), 'Bancários', 3);
insert into public.entregas_cestas (id, familia_id, voluntario_id, data_entrega, mes_referencia)
values ('8b0d2f4a-6c8e-4a0b-9d2f-6c8e0a2b4d52', '1d8f0b2c-4e6a-4b8d-8f2c-4e6a8b0d2f32',
        '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', now() + interval '40 days', '2099-01');
do $$ begin
  assert (select data_entrega <= now() from public.entregas_cestas where id = '8b0d2f4a-6c8e-4a0b-9d2f-6c8e0a2b4d52'), 'data ajustada';
  assert (select mes_referencia from public.entregas_cestas where id = '8b0d2f4a-6c8e-4a0b-9d2f-6c8e0a2b4d52')
         = to_char(now() at time zone 'America/Fortaleza', 'YYYY-MM'), 'mês do horário do servidor';
  raise notice 'OK  data futura ajustada para o horário do servidor (entrega não se perde)';
end $$;

do $$ begin
  insert into public.entregas_cestas (id, familia_id, voluntario_id, data_entrega, mes_referencia)
  values (gen_random_uuid(), '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31', '6f1c2a8e-4b7d-4c1e-9a2f-0d3b5e7a9c11', now() - interval '40 days', 'x');
  raise exception 'FALHOU: entrega em nome de outro voluntário aceita';
exception when insufficient_privilege then raise notice 'OK  entrega só em nome do próprio voluntário (RLS)';
end $$;

do $$ begin
  delete from public.entregas_cestas where id = '7a9c1e3f-5b7d-4f9a-8c1e-5b7d9f1a3c51';
  raise exception 'FALHOU: entrega excluída';
exception when insufficient_privilege then raise notice 'OK  usuários do app não excluem entregas (sem privilégio DELETE)';
end $$;

-- Estoque: cadastro, faixa FEFO calculada e baixa via movimentação.
insert into public.lotes_estoque (id, nome_item, categoria, quantidade_atual, unidade_medida, data_validade, data_entrada)
values ('3f5b7d9f-1a3c-4e5a-9b7d-1a3c5e7a9b61', 'Leite em Pó', 'outros', 12, 'un', current_date + 4, current_date),
       ('4a6c8e0a-2b4d-4f6b-8c8e-2b4d6f8b0c62', 'Feijão Carioca', 'graos', 30, 'kg', current_date + 15, current_date),
       ('5b7d9f1b-3c5e-4a7c-9d9f-3c5e7a9c1d63', 'Arroz Branco', 'graos', 50, 'kg', current_date + 45, current_date);
do $$ begin
  assert (select string_agg(nome_item || ':' || status_atual, ',' order by data_validade) from public.lotes_fefo)
         = 'Leite em Pó:vermelho,Feijão Carioca:amarelo,Arroz Branco:verde', 'FEFO + faixas';
  raise notice 'OK  visão FEFO ordenada com faixas vermelho/amarelo/verde';
end $$;

insert into public.movimentacoes_estoque (id, lote_id, quantidade, motivo, voluntario_id, criado_em)
values (gen_random_uuid(), '3f5b7d9f-1a3c-4e5a-9b7d-1a3c5e7a9b61', 5, 'distribuicao', '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', now());
do $$ begin
  assert (select quantidade_atual from public.lotes_estoque where id = '3f5b7d9f-1a3c-4e5a-9b7d-1a3c5e7a9b61') = 7;
  raise notice 'OK  baixa aplicada no saldo (12 → 7)';
end $$;

-- Reenvio da MESMA movimentação pelo motor de sincronização (resposta perdida): saldo não muda.
insert into public.movimentacoes_estoque (id, lote_id, quantidade, motivo, voluntario_id, criado_em)
values ('6c8e0a2c-4d6f-4b8d-8e0a-4d6f8b0d2e71', '3f5b7d9f-1a3c-4e5a-9b7d-1a3c5e7a9b61', 2, 'descarte_vencido', '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', now())
on conflict (id) do nothing;
insert into public.movimentacoes_estoque (id, lote_id, quantidade, motivo, voluntario_id, criado_em)
values ('6c8e0a2c-4d6f-4b8d-8e0a-4d6f8b0d2e71', '3f5b7d9f-1a3c-4e5a-9b7d-1a3c5e7a9b61', 2, 'descarte_vencido', '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', now())
on conflict (id) do nothing;
do $$ begin
  assert (select quantidade_atual from public.lotes_estoque where id = '3f5b7d9f-1a3c-4e5a-9b7d-1a3c5e7a9b61') = 5, 'reenvio não desconta 2x';
  raise notice 'OK  reenvio da mesma baixa não desconta o saldo duas vezes (7 → 5, não 3)';
end $$;

do $$ begin
  insert into public.movimentacoes_estoque (id, lote_id, quantidade, motivo, voluntario_id, criado_em)
  values (gen_random_uuid(), '3f5b7d9f-1a3c-4e5a-9b7d-1a3c5e7a9b61', 6, 'distribuicao', '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', now());
  raise exception 'FALHOU: saldo negativo';
exception when raise_exception then raise notice 'OK  baixa maior que o saldo rejeitada (ESTOQUE_INSUFICIENTE)';
end $$;

do $$ begin
  insert into public.lotes_estoque (id, nome_item, categoria, quantidade_atual, unidade_medida, data_validade, data_entrada)
  values (gen_random_uuid(), 'Sem validade', 'graos', 1, 'kg', null, current_date);
  raise exception 'FALHOU: lote sem validade';
exception when not_null_violation then raise notice 'OK  validade obrigatória';
end $$;

-- Turnos: voluntário não cria turno.
do $$ begin
  insert into public.voluntarios_turnos (id, voluntario_id, data_turno, periodo, funcao_alocada)
  values (gen_random_uuid(), '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', current_date + 6, 'manha', 'entrega_cestas');
  raise exception 'FALHOU: voluntário criou turno';
exception when insufficient_privilege then raise notice 'OK  só a coordenação cria turnos (RLS)';
end $$;
reset role;

-- ---------------------------------------------------------------- Coordenadora (Ana)
set role authenticated;
select set_config('request.jwt.claim.sub', '6f1c2a8e-4b7d-4c1e-9a2f-0d3b5e7a9c11', false);

insert into public.voluntarios_turnos (id, voluntario_id, data_turno, periodo, funcao_alocada)
values ('9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e81', '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', current_date + 6, 'manha', 'entrega_cestas');
do $$ begin raise notice 'OK  coordenadora cria turno'; end $$;
-- Reenvio da coordenação (upsert com on conflict do update) atualiza sem erro.
insert into public.voluntarios_turnos (id, voluntario_id, data_turno, periodo, funcao_alocada, atualizado_em)
values ('9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e81', '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', current_date + 6, 'manha', 'triagem_estoque', now())
on conflict (id) do update set funcao_alocada = excluded.funcao_alocada, atualizado_em = excluded.atualizado_em;
do $$ begin
  assert (select funcao_alocada from public.voluntarios_turnos where id = '9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e81') = 'triagem_estoque';
  raise notice 'OK  upsert da coordenação (on conflict do update) aplicado';
end $$;

do $$ begin
  insert into public.voluntarios_turnos (id, voluntario_id, data_turno, periodo, funcao_alocada)
  values (gen_random_uuid(), '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', current_date + 6, 'manha', 'triagem_estoque');
  raise exception 'FALHOU: alocação duplicada';
exception when unique_violation then raise notice 'OK  1 alocação por voluntário/data/período';
end $$;

update public.familias set status = 'inativo', atualizado_em = now() where id = '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31';
do $$ begin
  assert (select status from public.familias where id = '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31') = 'inativo';
  raise notice 'OK  coordenadora inativa família';
end $$;

-- Última escrita vence: alteração com data mais antiga é descartada.
update public.familias set status = 'ativo', atualizado_em = now() - interval '1 day' where id = '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31';
do $$ begin
  assert (select status from public.familias where id = '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31') = 'inativo';
  raise notice 'OK  edição offline mais antiga não sobrescreve a mais nova (LWW)';
end $$;

do $$ begin
  insert into public.entregas_cestas (id, familia_id, voluntario_id, data_entrega, mes_referencia)
  values (gen_random_uuid(), '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31', '6f1c2a8e-4b7d-4c1e-9a2f-0d3b5e7a9c11', now() - interval '40 days', 'x');
  raise exception 'FALHOU: entrega para família inativa';
exception when raise_exception then raise notice 'OK  família inativa não recebe cesta';
end $$;
reset role;

-- ---------------------------------------------------------------- Voluntário confirma a própria presença
set role authenticated;
select set_config('request.jwt.claim.sub', '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', false);

-- Reenvio de entrega já gravada (família inativada depois) não vira erro.
insert into public.entregas_cestas (id, familia_id, voluntario_id, data_entrega, mes_referencia)
values ('7a9c1e3f-5b7d-4f9a-8c1e-5b7d9f1a3c51', '0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31',
        '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42', now(), 'x')
on conflict (id) do nothing;
do $$ begin raise notice 'OK  reenvio de entrega já sincronizada é ignorado sem erro'; end $$;
update public.voluntarios_turnos set confirmacao_presenca = 'confirmado', atualizado_em = now()
 where id = '9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e81';
do $$ begin
  assert (select confirmacao_presenca from public.voluntarios_turnos where id = '9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e81') = 'confirmado';
  raise notice 'OK  voluntário confirma a própria presença';
end $$;
do $$ begin
  update public.voluntarios_turnos set data_turno = current_date + 30, atualizado_em = now()
   where id = '9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e81';
  raise exception 'FALHOU: voluntário alterou a data do turno';
exception when insufficient_privilege then raise notice 'OK  voluntário não altera data/função do turno';
end $$;
reset role;

-- ---------------------------------------------------------------- Histórico imutável (até para o dono do banco)
set role authenticated;
do $$ begin
  truncate public.entregas_cestas;
  raise exception 'FALHOU: truncate permitido';
exception when insufficient_privilege then raise notice 'OK  TRUNCATE negado (privilégios padrão do Supabase revogados)';
end $$;
reset role;

do $$ begin
  delete from public.entregas_cestas;
  raise exception 'FALHOU: exclusão física de entregas';
exception when raise_exception then raise notice 'OK  entregas sem exclusão física (mesmo como superusuário)';
end $$;

-- Usuário inativo perde o acesso.
set role authenticated;
select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999999', false);
do $$ begin
  assert (select count(*) from public.familias) = 0, 'inativo não vê famílias';
  raise notice 'OK  voluntário inativo não acessa dados';
end $$;
reset role;

do $$ begin raise notice '=== TODOS OS TESTES DO BANCO PASSARAM ==='; end $$;
