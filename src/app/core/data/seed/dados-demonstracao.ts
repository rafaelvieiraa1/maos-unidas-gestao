import type {
  EntregaCesta,
  Familia,
  LoteEstoque,
  PerfilAcesso,
  TurnoVoluntario,
  Voluntario,
} from '../../models';
import { gerarHashCpf, mascararCpf } from '../../utils/cpf';
import { adicionarDias, deDataIso, hojeIso, inicioDoMes, mesReferencia, proximoDiaDaSemana } from '../../utils/datas';
import { normalizarBusca } from '../../utils/texto';
import type { BancoLocal } from '../banco-local';

/**
 * Dados FICTÍCIOS do protótipo (seção 6 da especificação). Usados somente no
 * Modo Demonstração (sem Supabase configurado). Datas são relativas a "hoje"
 * para que o cenário funcione em qualquer dia.
 */

export interface UsuarioDemonstracao {
  id: string;
  email: string;
  /** SHA-256 da senha de demonstração (a senha em texto não é guardada no código de verificação). */
  senhaSha256: string;
  nome: string;
  perfil: PerfilAcesso;
}

export const ID_ANA_PAULA = '6f1c2a8e-4b7d-4c1e-9a2f-0d3b5e7a9c11';
export const ID_CARLOS_EDUARDO = '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42';

export const USUARIOS_DEMONSTRACAO: readonly UsuarioDemonstracao[] = [
  {
    id: ID_ANA_PAULA,
    email: 'ana.paula@maosunidas.example',
    senhaSha256: '4149d10cef9e0917773e4bfaf5632b54a9910e60d9a17a5af78db2954ab25d44',
    nome: 'Ana Paula Silva',
    perfil: 'coordenadora',
  },
  {
    id: ID_CARLOS_EDUARDO,
    email: 'carlos.eduardo@maosunidas.example',
    senhaSha256: '66435c91ed08457d5300c6e38a50a77a7e7d89fcfa813db1a32631b74bbf4587',
    nome: 'Carlos Eduardo',
    perfil: 'voluntario',
  },
];

/** Credenciais exibidas na tela de login apenas no Modo Demonstração. */
export const CREDENCIAIS_DEMONSTRACAO = {
  coordenadora: { email: 'ana.paula@maosunidas.example', senha: 'MaosUnidas2026' },
  voluntario: { email: 'carlos.eduardo@maosunidas.example', senha: 'Voluntario2026' },
} as const;

const OUTROS_VOLUNTARIOS: ReadonlyArray<{ id: string; nome: string }> = [
  { id: 'a1e5c3d7-2f4b-4a6c-8e9d-1b3f5a7c9e01', nome: 'Joana Ferreira' },
  { id: 'b2f6d4e8-3a5c-4b7d-9f0e-2c4a6b8d0f02', nome: 'Pedro Henrique Lima' },
  { id: 'c3a7e5f9-4b6d-4c8e-8a1f-3d5b7c9e1a03', nome: 'Luciana Araújo' },
  { id: 'd4b8f6a0-5c7e-4d9f-9b2a-4e6c8d0f2b04', nome: 'Marcos Vinícius Souza' },
  { id: 'e5c9a7b1-6d8f-4e0a-8c3b-5f7d9e1a3c05', nome: 'Fernanda Costa' },
  { id: 'f6d0b8c2-7e9a-4f1b-9d4c-6a8e0f2b4d06', nome: 'Raimundo Nonato Alves' },
];

const CHAVE_SEMENTE = 'semente_demonstracao';

/** Insere o cenário fictício uma única vez por aparelho. */
export async function semearDemonstracao(db: BancoLocal, agora: Date = new Date()): Promise<boolean> {
  if (await db.meta.get(CHAVE_SEMENTE)) return false;

  const hoje = hojeIso(agora);
  const ha30Dias = deDataIso(adicionarDias(hoje, -30)).toISOString();

  const voluntarios: Voluntario[] = [
    ...USUARIOS_DEMONSTRACAO.map((u) => ({
      id: u.id,
      nome_completo: u.nome,
      perfil_acesso: u.perfil,
      ativo: true,
      sincronizado: true,
    })),
    ...OUTROS_VOLUNTARIOS.map((v) => ({
      id: v.id,
      nome_completo: v.nome,
      perfil_acesso: 'voluntario' as const,
      ativo: true,
      sincronizado: true,
    })),
  ];

  // CPFs fictícios completos (válidos) — somente o hash e a máscara são gravados.
  const cpfMaria = '10548291446';
  const cpfSeverina = '20871930293';
  const familia = async (
    id: string,
    nome: string,
    cpf: string,
    bairro: string,
    moradores: number,
  ): Promise<Familia> => ({
    id,
    nome_responsavel: nome,
    nome_busca: normalizarBusca(nome),
    documento_cpf: mascararCpf(cpf),
    documento_cpf_hash: await gerarHashCpf(cpf),
    telefone_contato: null,
    bairro_referencia: bairro,
    qtd_moradores: moradores,
    status: 'ativo',
    criado_em: ha30Dias,
    atualizado_em: ha30Dias,
    sincronizado: true,
    conflito: null,
  });

  const familias = await Promise.all([
    familia('0c7e9a1b-3d5f-4a7c-9e1b-3d5f7a9c1e31', 'Maria José da Conceição', cpfMaria, 'Mangabeira IV', 4),
    familia('1d8f0b2c-4e6a-4b8d-8f2c-4e6a8b0d2f32', 'Severina Oliveira Santos', cpfSeverina, 'Bancários', 3),
  ]);

  // Severina já retirou a cesta neste mês (2 dias atrás, sem sair do mês corrente).
  const dataSeverinaIso = [adicionarDias(hoje, -2), inicioDoMes(hoje)].sort().reverse()[0];
  const dataSeverina = deDataIso(dataSeverinaIso);
  dataSeverina.setHours(9, 40, 0, 0);
  const entregas: EntregaCesta[] = [
    {
      id: '7a9c1e3f-5b7d-4f9a-8c1e-5b7d9f1a3c51',
      familia_id: familias[1].id,
      voluntario_id: ID_CARLOS_EDUARDO,
      data_entrega: dataSeverina.toISOString(),
      mes_referencia: mesReferencia(dataSeverina),
      observacao: null,
      sincronizado: false, // pendência 1 de 2
      conflito: null,
    },
  ];

  const lote = (
    id: string,
    nome: string,
    categoria: LoteEstoque['categoria'],
    quantidade: number,
    unidade: LoteEstoque['unidade_medida'],
    diasValidade: number,
    status: LoteEstoque['status_alerta'],
    sincronizado: boolean,
  ): LoteEstoque => ({
    id,
    nome_item: nome,
    categoria,
    quantidade_atual: quantidade,
    unidade_medida: unidade,
    data_validade: adicionarDias(hoje, diasValidade),
    data_entrada: adicionarDias(hoje, -10),
    status_alerta: status,
    criado_em: ha30Dias,
    sincronizado,
    conflito: null,
  });

  const lotes: LoteEstoque[] = [
    lote('3f5b7d9f-1a3c-4e5a-9b7d-1a3c5e7a9b61', 'Leite em Pó', 'outros', 12, 'un', 4, 'vermelho', false), // pendência 2 de 2
    lote('4a6c8e0a-2b4d-4f6b-8c8e-2b4d6f8b0c62', 'Feijão Carioca', 'graos', 30, 'kg', 15, 'amarelo', true),
    lote('5b7d9f1b-3c5e-4a7c-9d9f-3c5e7a9c1d63', 'Arroz Branco', 'graos', 50, 'kg', 45, 'verde', true),
  ];

  // Escala: próximo sábado (ou hoje, se for sábado).
  const sabado = proximoDiaDaSemana(6, hoje);
  const turno = (
    id: string,
    voluntarioId: string,
    periodo: TurnoVoluntario['periodo'],
    funcao: TurnoVoluntario['funcao_alocada'],
    confirmacao: TurnoVoluntario['confirmacao_presenca'],
  ): TurnoVoluntario => ({
    id,
    voluntario_id: voluntarioId,
    data_turno: sabado,
    periodo,
    funcao_alocada: funcao,
    confirmacao_presenca: confirmacao,
    atualizado_em: ha30Dias,
    sincronizado: true,
    conflito: null,
  });

  const turnos: TurnoVoluntario[] = [
    // Manhã — Entrega de Cestas: 6 voluntários confirmados + Ana Paula e Carlos pendentes.
    ...OUTROS_VOLUNTARIOS.map((v, i) =>
      turno(`9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e${String(70 + i)}`, v.id, 'manha', 'entrega_cestas', 'confirmado'),
    ),
    turno('9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e80', ID_ANA_PAULA, 'manha', 'entrega_cestas', 'pendente'),
    turno('9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e81', ID_CARLOS_EDUARDO, 'manha', 'entrega_cestas', 'pendente'),
    // Tarde — Triagem de Estoque: equipe insuficiente (demonstra o alerta de falta de equipe).
    turno('9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e90', OUTROS_VOLUNTARIOS[0].id, 'tarde', 'triagem_estoque', 'confirmado'),
    turno('9c1e3a5c-7d9f-4b1d-8e3a-7d9f1b3d5e91', OUTROS_VOLUNTARIOS[1].id, 'tarde', 'triagem_estoque', 'pendente'),
  ];

  await db.transaction(
    'rw',
    [db.voluntarios, db.familias, db.entregas_cestas, db.lotes_estoque, db.voluntarios_turnos, db.meta],
    async () => {
      await db.voluntarios.bulkPut(voluntarios);
      await db.familias.bulkPut(familias);
      await db.entregas_cestas.bulkPut(entregas);
      await db.lotes_estoque.bulkPut(lotes);
      await db.voluntarios_turnos.bulkPut(turnos);
      await db.meta.put({ chave: CHAVE_SEMENTE, valor: agora.toISOString() });
    },
  );
  return true;
}
