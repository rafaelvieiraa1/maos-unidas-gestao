import type { EntregaCesta, Familia, TurnoVoluntario, Voluntario } from '../models';
import { ultimasEntregasPorFamilia, verificarElegibilidade } from './entrega.regras';
import { agruparTurnos, grupoEmDestaque, situacaoEquipe } from './escala.regras';
import { buscarFamilias } from './familia.regras';
import { descreverSelo } from './sincronizacao.service';

function familia(
  id: string,
  nome: string,
  cpf: string,
  status: Familia['status'] = 'ativo',
): Familia {
  return {
    id,
    nome_responsavel: nome,
    nome_busca: nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(),
    documento_cpf: cpf,
    documento_cpf_hash: id,
    telefone_contato: null,
    bairro_referencia: 'Mangabeira IV',
    qtd_moradores: 4,
    status,
    criado_em: '',
    atualizado_em: '',
    sincronizado: true,
  };
}

function entrega(
  id: string,
  familiaId: string,
  data: string,
  conflito: string | null = null,
): EntregaCesta {
  return {
    id,
    familia_id: familiaId,
    voluntario_id: 'v',
    data_entrega: data,
    mes_referencia: data.slice(0, 7),
    observacao: null,
    sincronizado: true,
    conflito,
  };
}

describe('Trava mensal (RF02)', () => {
  it('libera família ativa sem entrega no mês', () => {
    expect(verificarElegibilidade({ status: 'ativo' }, undefined)).toEqual({ apta: true });
  });

  it('bloqueia família já atendida, inativa ou inexistente', () => {
    expect(verificarElegibilidade({ status: 'ativo' }, { mes_referencia: '2026-12' })).toEqual({
      apta: false,
      motivo: 'ja_atendida',
    });
    expect(verificarElegibilidade({ status: 'inativo' }, undefined)).toEqual({
      apta: false,
      motivo: 'familia_inativa',
    });
    expect(verificarElegibilidade(null, undefined)).toEqual({
      apta: false,
      motivo: 'familia_inexistente',
    });
  });

  it('considera a última entrega válida de cada família (ignora conflitos)', () => {
    const mapa = ultimasEntregasPorFamilia([
      entrega('1', 'f1', '2026-11-03T10:00:00Z'),
      entrega('2', 'f1', '2026-12-04T10:00:00Z'),
      entrega('3', 'f2', '2026-12-05T10:00:00Z', 'ja_atendida_no_mes'),
    ]);
    expect(mapa.get('f1')?.id).toBe('2');
    expect(mapa.has('f2')).toBe(false);
  });
});

describe('Busca de famílias (RF01)', () => {
  const lista = [
    familia('1', 'Maria José da Conceição', '***.482.914-**'),
    familia('2', 'Severina Oliveira Santos', '***.719.302-**'),
    familia('3', 'José Inativo', '***.111.222-**', 'inativo'),
  ];

  it('busca por nome sem acento e em qualquer ordem', () => {
    expect(buscarFamilias(lista, 'maria conceicao').map((f) => f.id)).toEqual(['1']);
    expect(buscarFamilias(lista, 'JOSÉ').map((f) => f.id)).toEqual(['1', '3']);
  });

  it('busca por CPF parcial ou completo (dígitos centrais)', () => {
    expect(buscarFamilias(lista, '482.914').map((f) => f.id)).toEqual(['1']);
    expect(buscarFamilias(lista, '719').map((f) => f.id)).toEqual(['2']);
    expect(buscarFamilias(lista, '105.482.914-46').map((f) => f.id)).toEqual(['1']);
  });

  it('sem termo lista ativas primeiro, em ordem alfabética', () => {
    expect(buscarFamilias(lista, '').map((f) => f.id)).toEqual(['1', '2', '3']);
  });
});

describe('Escala (RF04)', () => {
  const voluntarios: Voluntario[] = ['a', 'b', 'c', 'd'].map((id) => ({
    id,
    nome_completo: `Pessoa ${id.toUpperCase()}`,
    perfil_acesso: 'voluntario',
    ativo: true,
    sincronizado: true,
  }));
  const turno = (
    id: string,
    vol: string,
    data: string,
    periodo: TurnoVoluntario['periodo'],
    conf: TurnoVoluntario['confirmacao_presenca'],
  ): TurnoVoluntario => ({
    id,
    voluntario_id: vol,
    data_turno: data,
    periodo,
    funcao_alocada: 'entrega_cestas',
    confirmacao_presenca: conf,
    atualizado_em: '',
    sincronizado: true,
  });

  it('classifica a equipe (falta < 3 ≤ adequada ≤ 8 < excesso)', () => {
    expect(situacaoEquipe(2)).toBe('falta');
    expect(situacaoEquipe(3)).toBe('adequada');
    expect(situacaoEquipe(8)).toBe('adequada');
    expect(situacaoEquipe(9)).toBe('excesso');
  });

  it('agrupa por dia/período/função e conta confirmações', () => {
    const grupos = agruparTurnos(
      [
        turno('1', 'a', '2026-12-12', 'tarde', 'confirmado'),
        turno('2', 'b', '2026-12-12', 'manha', 'confirmado'),
        turno('3', 'c', '2026-12-12', 'manha', 'pendente'),
        turno('4', 'd', '2026-12-12', 'manha', 'ausente'),
      ],
      voluntarios,
    );
    expect(grupos.map((g) => g.periodo)).toEqual(['manha', 'tarde']);
    expect(grupos[0]).toMatchObject({
      confirmados: 1,
      pendentes: 1,
      ausentes: 1,
      situacao: 'falta',
    });
    expect(grupos[0].escalados.map((e) => e.nome_voluntario)).toEqual([
      'Pessoa B',
      'Pessoa C',
      'Pessoa D',
    ]);
  });

  it('destaca o próximo turno do usuário', () => {
    const grupos = agruparTurnos(
      [
        turno('1', 'a', '2026-12-12', 'manha', 'confirmado'),
        turno('2', 'b', '2026-12-19', 'manha', 'pendente'),
      ],
      voluntarios,
    );
    expect(grupoEmDestaque(grupos, 'b', '2026-12-06')?.data_turno).toBe('2026-12-19');
    expect(grupoEmDestaque(grupos, 'x', '2026-12-06')?.data_turno).toBe('2026-12-12');
    expect(grupoEmDestaque(grupos, 'a', '2026-12-20')).toBeNull();
  });
});

describe('Selo multimodal de conexão (Tela 1)', () => {
  it('exibe o texto da especificação no modo offline', () => {
    expect(descreverSelo('offline', false, 2).texto).toBe(
      'Modo Offline Ativo — 2 registros aguardando sincronização',
    );
    expect(descreverSelo('desabilitado', true, 1).texto).toBe(
      'Modo Offline Ativo — 1 registro aguardando sincronização',
    );
    expect(descreverSelo('offline', false, 2)).toMatchObject({
      tipo: 'atencao',
      icone: 'sem-sinal',
    });
  });

  it('indica sincronizado, pendente, erro e sessão expirada', () => {
    expect(descreverSelo('ocioso', true, 0)).toMatchObject({
      tipo: 'sucesso',
      texto: 'Online — todos os registros sincronizados',
    });
    expect(descreverSelo('ocioso', true, 3)).toMatchObject({
      tipo: 'atencao',
      podeSincronizar: true,
    });
    expect(descreverSelo('erro', true, 1)).toMatchObject({ tipo: 'perigo', podeSincronizar: true });
    expect(descreverSelo('sessao_expirada', true, 1)).toMatchObject({ precisaEntrar: true });
  });
});
