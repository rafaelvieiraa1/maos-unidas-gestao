import { TestBed } from '@angular/core/testing';
import {
  USUARIO_COORDENADORA,
  USUARIO_VOLUNTARIO,
  aguardarReatividade,
  configurarAmbiente,
} from '../../../testing/ambiente-teste';
import { contarPendentes } from '../data/sync/motor-sincronizacao.service';
import { ID_ANA_PAULA, semearDemonstracao } from '../data/seed/dados-demonstracao';
import { ehErroNegocio } from '../errors/erro-negocio';
import { adicionarDias, hojeIso, proximoDiaDaSemana } from '../utils/datas';
import { EntregaService } from './entrega.service';
import { EscalaService } from './escala.service';
import { EstoqueService } from './estoque.service';
import { FamiliaService } from './familia.service';

async function erroDe(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (e) {
    return ehErroNegocio(e) ? e.codigo : String(e);
  }
  return 'sem_erro';
}

describe('Dados fictícios do protótipo (modo demonstração)', () => {
  it('cria o cenário da especificação com 2 registros aguardando sincronização', async () => {
    const { db } = configurarAmbiente();
    expect(await semearDemonstracao(db)).toBe(true);
    expect(await semearDemonstracao(db)).toBe(false); // idempotente

    const familias = await db.familias.toArray();
    expect(familias.map((f) => f.documento_cpf).sort()).toEqual([
      '***.482.914-**',
      '***.719.302-**',
    ]);
    expect(await db.lotes_estoque.count()).toBe(3);
    expect(await contarPendentes(db)).toBe(2);

    const turnos = await db.voluntarios_turnos
      .where('data_turno')
      .equals(proximoDiaDaSemana(6))
      .toArray();
    const manha = turnos.filter(
      (t) => t.periodo === 'manha' && t.funcao_alocada === 'entrega_cestas',
    );
    expect(manha.filter((t) => t.confirmacao_presenca === 'confirmado')).toHaveLength(6);
  });
});

describe('EntregaService — trava mensal offline (RF02)', () => {
  it('aprova a 1ª cesta do mês e bloqueia a 2ª', async () => {
    const { db } = configurarAmbiente(USUARIO_VOLUNTARIO);
    await semearDemonstracao(db);
    const servico = TestBed.inject(EntregaService);
    const maria = (await db.familias.where('nome_busca').startsWith('maria').first())!;

    const primeira = await servico.registrarEntrega(maria.id, 'Retirada pela filha');
    expect(primeira.tipo).toBe('aprovada');
    if (primeira.tipo === 'aprovada') {
      expect(primeira.entrega.voluntario_id).toBe(USUARIO_VOLUNTARIO.id);
      expect(primeira.entrega.mes_referencia).toMatch(/^\d{4}-\d{2}$/);
      expect(primeira.entrega.sincronizado).toBe(false);
    }

    const segunda = await servico.registrarEntrega(maria.id);
    expect(segunda).toMatchObject({ tipo: 'bloqueada', motivo: 'ja_atendida' });
    expect(await db.entregas_cestas.where('familia_id').equals(maria.id).count()).toBe(1);
    expect(servico.ultimoResultado()).toEqual(segunda);
  });

  it('bloqueia Severina (já atendida no mês) e família inativa', async () => {
    const { db } = configurarAmbiente();
    await semearDemonstracao(db);
    const servico = TestBed.inject(EntregaService);
    const severina = (await db.familias.where('nome_busca').startsWith('severina').first())!;
    expect(await servico.registrarEntrega(severina.id)).toMatchObject({
      tipo: 'bloqueada',
      motivo: 'ja_atendida',
    });

    const maria = (await db.familias.where('nome_busca').startsWith('maria').first())!;
    await db.familias.update(maria.id, { status: 'inativo' });
    expect(await servico.registrarEntrega(maria.id)).toMatchObject({
      tipo: 'bloqueada',
      motivo: 'familia_inativa',
    });
  });

  it('dois toques simultâneos geram uma única entrega (transação atômica)', async () => {
    const { db } = configurarAmbiente();
    await semearDemonstracao(db);
    const servico = TestBed.inject(EntregaService);
    const maria = (await db.familias.where('nome_busca').startsWith('maria').first())!;
    const resultados = await Promise.all([
      servico.registrarEntrega(maria.id),
      servico.registrarEntrega(maria.id),
    ]);
    expect(resultados.filter((r) => r.tipo === 'aprovada')).toHaveLength(1);
    expect(await db.entregas_cestas.where('familia_id').equals(maria.id).count()).toBe(1);
  });

  it('rejeita observação com HTML', async () => {
    const { db } = configurarAmbiente();
    await semearDemonstracao(db);
    const servico = TestBed.inject(EntregaService);
    const maria = (await db.familias.where('nome_busca').startsWith('maria').first())!;
    expect(await erroDe(servico.registrarEntrega(maria.id, '<script>x</script>'))).toBe(
      'texto_invalido',
    );
  });
});

describe('FamiliaService — cadastro único (RF01)', () => {
  it('cadastra sem guardar o CPF completo e impede duplicidade', async () => {
    const { db } = configurarAmbiente(USUARIO_VOLUNTARIO);
    const servico = TestBed.inject(FamiliaService);
    const dados = {
      nome_responsavel: '  Josefa   Ramos Lima ',
      cpf: '529.982.247-25',
      telefone_contato: '83987654321',
      bairro_referencia: 'Mangabeira II',
      qtd_moradores: 5,
    };
    const familia = await servico.cadastrar(dados);
    expect(familia.nome_responsavel).toBe('Josefa Ramos Lima');
    expect(familia.documento_cpf).toBe('***.982.247-**');
    expect(familia.telefone_contato).toBe('(83) 98765-4321');
    expect(JSON.stringify(await db.familias.get(familia.id))).not.toContain('52998224725');

    expect(await erroDe(servico.cadastrar({ ...dados, nome_responsavel: 'Outra Pessoa' }))).toBe(
      'cpf_duplicado',
    );
    expect(await erroDe(servico.cadastrar({ ...dados, cpf: '529.982.247-24' }))).toBe(
      'cpf_invalido',
    );
    expect(
      await erroDe(servico.cadastrar({ ...dados, cpf: '11144477735', qtd_moradores: 0 })),
    ).toBe('moradores_invalido');
    expect(
      await erroDe(servico.cadastrar({ ...dados, cpf: '11144477735', bairro_referencia: '<b>' })),
    ).toBe('texto_invalido');
  });

  it('somente a coordenação ativa/inativa famílias', async () => {
    configurarAmbiente(USUARIO_VOLUNTARIO);
    const servico = TestBed.inject(FamiliaService);
    const f = await servico.cadastrar({
      nome_responsavel: 'Fulana de Tal',
      cpf: '11144477735',
      bairro_referencia: 'Bancários',
      qtd_moradores: 2,
    });
    expect(await erroDe(servico.alterarStatus(f.id, 'inativo'))).toBe('sem_permissao');
  });

  it('coordenação inativa e o registro volta a ficar pendente de sincronização', async () => {
    const { db } = configurarAmbiente(USUARIO_COORDENADORA);
    await semearDemonstracao(db);
    const servico = TestBed.inject(FamiliaService);
    const maria = (await db.familias.where('nome_busca').startsWith('maria').first())!;
    await servico.alterarStatus(maria.id, 'inativo');
    const atualizada = (await db.familias.get(maria.id))!;
    expect(atualizada.status).toBe('inativo');
    expect(atualizada.sincronizado).toBe(false);
  });
});

describe('EstoqueService — lotes e baixa FEFO (RF03)', () => {
  it('exige validade, rejeita lote vencido e calcula a faixa de alerta', async () => {
    configurarAmbiente();
    const servico = TestBed.inject(EstoqueService);
    const hoje = hojeIso();
    const base = {
      nome_item: 'Feijão Carioca',
      categoria: 'graos' as const,
      quantidade: 30,
      unidade_medida: 'kg' as const,
      data_entrada: hoje,
    };
    expect(await erroDe(servico.cadastrarLote({ ...base, data_validade: '' }))).toBe(
      'validade_obrigatoria',
    );
    expect(
      await erroDe(servico.cadastrarLote({ ...base, data_validade: adicionarDias(hoje, -1) })),
    ).toBe('lote_vencido');
    expect(
      await erroDe(
        servico.cadastrarLote({ ...base, data_validade: adicionarDias(hoje, 15), quantidade: 0 }),
      ),
    ).toBe('quantidade_invalida');
    expect(
      await erroDe(
        servico.cadastrarLote({
          ...base,
          data_validade: adicionarDias(hoje, 15),
          data_entrada: adicionarDias(hoje, 1),
        }),
      ),
    ).toBe('entrada_invalida');
    const lote = await servico.cadastrarLote({ ...base, data_validade: adicionarDias(hoje, 15) });
    expect(lote.status_alerta).toBe('amarelo');
  });

  it('dá baixa sem deixar saldo negativo e lista em ordem FEFO', async () => {
    const { db } = configurarAmbiente(USUARIO_VOLUNTARIO);
    await semearDemonstracao(db);
    const servico = TestBed.inject(EstoqueService);
    await aguardarReatividade();
    expect(servico.lotesFefo().map((l) => l.nome_item)).toEqual([
      'Leite em Pó',
      'Feijão Carioca',
      'Arroz Branco',
    ]);

    const leite = servico.lotesFefo()[0];
    const depois = await servico.darBaixa(leite.id, 5, 'distribuicao');
    expect(depois.quantidade_atual).toBe(7);
    expect(await erroDe(servico.darBaixa(leite.id, 8, 'distribuicao'))).toBe(
      'quantidade_insuficiente',
    );
    expect(await db.movimentacoes_estoque.count()).toBe(1);

    await servico.darBaixa(leite.id, 7, 'descarte_vencido');
    await aguardarReatividade();
    expect(servico.lotesFefo().map((l) => l.nome_item)).toEqual(['Feijão Carioca', 'Arroz Branco']);
  });
});

describe('EscalaService — turnos (RF04)', () => {
  it('confirma presença em um toque e só a coordenação cria turnos', async () => {
    const { db } = configurarAmbiente(USUARIO_VOLUNTARIO);
    await semearDemonstracao(db);
    const servico = TestBed.inject(EscalaService);
    await aguardarReatividade();

    const minha = servico.minhaAlocacaoEmDestaque();
    expect(minha?.confirmacao_presenca).toBe('pendente');
    await servico.confirmarPresenca(minha!.id);
    await aguardarReatividade();
    expect(servico.turnoEmDestaque()?.confirmados).toBe(7);

    // Voluntário não altera a presença de outra pessoa nem cria turnos.
    const daAna = servico
      .turnoEmDestaque()!
      .escalados.find((e) => e.voluntario_id === ID_ANA_PAULA)!;
    expect(await erroDe(servico.alterarConfirmacao(daAna.id, 'confirmado'))).toBe('sem_permissao');
    expect(
      await erroDe(
        servico.criarTurnos({
          voluntario_ids: [ID_ANA_PAULA],
          data_turno: hojeIso(),
          periodo: 'tarde',
          funcao_alocada: 'triagem_estoque',
        }),
      ),
    ).toBe('sem_permissao');
  });

  it('não escala a mesma pessoa duas vezes no mesmo período', async () => {
    const { db } = configurarAmbiente(USUARIO_COORDENADORA);
    await semearDemonstracao(db);
    const servico = TestBed.inject(EscalaService);
    await aguardarReatividade();
    const sabado = proximoDiaDaSemana(6);
    const r = await servico.criarTurnos({
      voluntario_ids: [ID_ANA_PAULA, ID_ANA_PAULA],
      data_turno: sabado,
      periodo: 'manha',
      funcao_alocada: 'triagem_estoque',
    });
    expect(r.criados).toBe(0);
    expect(r.jaEscalados).toEqual(['Ana Paula Silva']);
    expect(
      await erroDe(
        servico.criarTurnos({
          voluntario_ids: [ID_ANA_PAULA],
          data_turno: adicionarDias(hojeIso(), -1),
          periodo: 'tarde',
          funcao_alocada: 'triagem_estoque',
        }),
      ),
    ).toBe('data_invalida');
  });
});
