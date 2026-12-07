#!/usr/bin/env node
/**
 * Carrega dados no Supabase usando a chave service_role — RODE SOMENTE NO SEU COMPUTADOR.
 * A chave secreta nunca vai para o frontend nem para o Git.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/semear-supabase.mjs
 *       → contas Ana Paula (coordenadora) e Carlos Eduardo (voluntário) + dados fictícios da especificação
 *
 *   ... node scripts/semear-supabase.mjs --desempenho
 *       → acrescenta a massa do teste de desempenho: 150 famílias, 300 entregas e 80 lotes
 */
import { createClient } from '@supabase/supabase-js';
import { randomUUID, pbkdf2Sync } from 'node:crypto';

const url = process.env.SUPABASE_URL;
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !chave) {
  console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (somente no terminal local).');
  process.exit(1);
}
const desempenho = process.argv.includes('--desempenho');
const sb = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });

const hoje = new Date();
const iso = (d) => d.toISOString().slice(0, 10);
const dias = (n) => {
  const d = new Date(hoje);
  d.setDate(d.getDate() + n);
  return d;
};

// Mesmo algoritmo do app (src/app/core/utils/cpf.ts).
const hashCpf = (cpf) => pbkdf2Sync(cpf, 'maos-unidas-gestao:cpf:v1', 100_000, 32, 'sha256').toString('hex');
const mascarar = (cpf) => `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;
function completarCpf(base9) {
  const n = base9.split('').map(Number);
  const dv = (arr, peso) => {
    const r = (arr.reduce((a, d, i) => a + d * (peso - i), 0) * 10) % 11;
    return r === 10 ? 0 : r;
  };
  n.push(dv(n, 10));
  n.push(dv(n, 11));
  return n.join('');
}

async function garantirUsuario(email, senha, nome, perfil) {
  const { data: lista } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const existente = lista?.users.find((u) => u.email === email);
  if (existente) return existente.id;
  const { data, error } = await sb.auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true,
    user_metadata: { nome_completo: nome },
    app_metadata: { perfil_acesso: perfil },
  });
  if (error) throw error;
  return data.user.id;
}

function garantir({ error }) {
  if (error) throw error;
}

const ana = await garantirUsuario('ana.paula@maosunidas.example', 'MaosUnidas2026', 'Ana Paula Silva', 'coordenadora');
const carlos = await garantirUsuario('carlos.eduardo@maosunidas.example', 'Voluntario2026', 'Carlos Eduardo', 'voluntario');
console.log('Contas: Ana Paula (coordenadora) e Carlos Eduardo (voluntário).');

// ---------------------------------------------------------------- Dados fictícios da especificação
const familias = [
  { cpf: '10548291446', nome: 'Maria José da Conceição', bairro: 'Mangabeira IV', moradores: 4 },
  { cpf: '20871930293', nome: 'Severina Oliveira Santos', bairro: 'Bancários', moradores: 3 },
].map((f) => ({
  id: randomUUID(),
  nome_responsavel: f.nome,
  documento_cpf: mascarar(f.cpf),
  documento_cpf_hash: hashCpf(f.cpf),
  bairro_referencia: f.bairro,
  qtd_moradores: f.moradores,
  status: 'ativo',
  criado_por: ana,
}));
garantir(await sb.from('familias').upsert(familias, { onConflict: 'documento_cpf_hash', ignoreDuplicates: true }));
const { data: severina } = await sb
  .from('familias')
  .select('id')
  .eq('documento_cpf_hash', familias[1].documento_cpf_hash)
  .single();

const diaSeverina = new Date(Math.max(dias(-2).getTime(), new Date(hoje.getFullYear(), hoje.getMonth(), 1, 9, 40).getTime()));
await sb.from('entregas_cestas').insert({
  id: randomUUID(),
  familia_id: severina.id,
  voluntario_id: carlos,
  data_entrega: diaSeverina.toISOString(),
  mes_referencia: iso(diaSeverina).slice(0, 7),
}); // ignora erro se já existir (trava mensal)

// Lotes só na primeira execução (o script pode ser rodado de novo sem duplicar o estoque).
const { count: lotesExistentes } = await sb.from('lotes_estoque').select('id', { count: 'exact', head: true });
if (!lotesExistentes) garantir(
  await sb.from('lotes_estoque').insert([
    { id: randomUUID(), nome_item: 'Leite em Pó', categoria: 'outros', quantidade_atual: 12, unidade_medida: 'un', data_validade: iso(dias(4)), data_entrada: iso(dias(-10)) },
    { id: randomUUID(), nome_item: 'Feijão Carioca', categoria: 'graos', quantidade_atual: 30, unidade_medida: 'kg', data_validade: iso(dias(15)), data_entrada: iso(dias(-10)) },
    { id: randomUUID(), nome_item: 'Arroz Branco', categoria: 'graos', quantidade_atual: 50, unidade_medida: 'kg', data_validade: iso(dias(45)), data_entrada: iso(dias(-10)) },
  ]),
);

// Escala do próximo sábado (manhã — Entrega de Cestas): 6 confirmados + Ana e Carlos pendentes.
const sabado = dias((6 - hoje.getDay() + 7) % 7);
const nomes = ['Joana Ferreira', 'Pedro Henrique Lima', 'Luciana Araújo', 'Marcos Vinícius Souza', 'Fernanda Costa', 'Raimundo Nonato Alves'];
const outros = [];
for (const [i, nome] of nomes.entries()) {
  outros.push(await garantirUsuario(`voluntario${i + 1}@maosunidas.example`, `Voluntario${i + 1}2026`, nome, 'voluntario'));
}
const turnos = [
  ...outros.map((id) => ({ voluntario_id: id, confirmacao_presenca: 'confirmado' })),
  { voluntario_id: ana, confirmacao_presenca: 'pendente' },
  { voluntario_id: carlos, confirmacao_presenca: 'pendente' },
].map((t) => ({ id: randomUUID(), data_turno: iso(sabado), periodo: 'manha', funcao_alocada: 'entrega_cestas', ...t }));
garantir(await sb.from('voluntarios_turnos').upsert(turnos, { onConflict: 'voluntario_id,data_turno,periodo', ignoreDuplicates: true }));
console.log('Dados fictícios da especificação carregados.');

// ---------------------------------------------------------------- Massa de desempenho (RNF03)
if (desempenho) {
  const bairros = ['Mangabeira I', 'Mangabeira II', 'Mangabeira IV', 'Bancários', 'Cidade Verde', 'José Américo'];
  const massa = Array.from({ length: 150 }, (_, i) => {
    const cpf = completarCpf(String(300000000 + i * 7919).padStart(9, '0').slice(0, 9));
    return {
      id: randomUUID(),
      nome_responsavel: `Família Teste ${String(i + 1).padStart(3, '0')}`,
      documento_cpf: mascarar(cpf),
      documento_cpf_hash: hashCpf(cpf),
      bairro_referencia: bairros[i % bairros.length],
      qtd_moradores: (i % 6) + 1,
      status: 'ativo',
    };
  });
  garantir(await sb.from('familias').upsert(massa, { onConflict: 'documento_cpf_hash', ignoreDuplicates: true }));

  // 300 entregas: 150 famílias × 2 meses anteriores.
  const entregas = [];
  for (const [i, f] of massa.entries()) {
    for (const mesesAtras of [1, 2]) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() - mesesAtras, 5 + (i % 20), 10, 0);
      entregas.push({ id: randomUUID(), familia_id: f.id, voluntario_id: carlos, data_entrega: d.toISOString(), mes_referencia: iso(d).slice(0, 7) });
    }
  }
  for (let i = 0; i < entregas.length; i += 100) {
    await sb.from('entregas_cestas').upsert(entregas.slice(i, i + 100), { onConflict: 'familia_id,mes_referencia', ignoreDuplicates: true });
  }

  const itens = [['Arroz', 'graos', 'kg'], ['Feijão', 'graos', 'kg'], ['Macarrão', 'graos', 'pacote'], ['Óleo', 'outros', 'litro'], ['Sardinha', 'enlatados', 'un'], ['Sabonete', 'higiene', 'un'], ['Leite', 'pereciveis', 'litro'], ['Açúcar', 'graos', 'kg']];
  const lotes = Array.from({ length: 80 }, (_, i) => {
    const [nome, categoria, unidade] = itens[i % itens.length];
    return { id: randomUUID(), nome_item: `${nome} lote ${i + 1}`, categoria, quantidade_atual: 5 + (i % 40), unidade_medida: unidade, data_validade: iso(dias(1 + ((i * 3) % 120))), data_entrada: iso(dias(-(i % 15))) };
  });
  garantir(await sb.from('lotes_estoque').insert(lotes));
  console.log('Massa de desempenho: 150 famílias, 300 entregas e 80 lotes.');
}
