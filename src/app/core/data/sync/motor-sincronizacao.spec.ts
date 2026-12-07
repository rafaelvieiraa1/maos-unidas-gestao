import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SupabaseFalso } from '../../../../testing/supabase-falso';
import { CONFIGURACAO_APP, criarConfiguracao } from '../../config/app-config';
import type {
  EntregaCesta,
  Familia,
  LoteEstoque,
  MovimentacaoEstoque,
  TurnoVoluntario,
} from '../../models';
import { SincronizacaoService } from '../../services/sincronizacao.service';
import { adicionarDias, hojeIso, mesReferencia } from '../../utils/datas';
import { BANCO_LOCAL, BancoLocal } from '../banco-local';
import { ClienteSupabaseService } from '../cliente-supabase.service';
import { CHAVE_TURNOS_REMOVIDOS } from '../repositorios/escala.repository';
import { ConectividadeService } from './conectividade.service';
import {
  ErroSessaoExpirada,
  MotorSincronizacaoService,
  contarPendentes,
} from './motor-sincronizacao.service';

/**
 * Testes de integração do motor Offline-First: IndexedDB em memória (Dexie + fake-indexeddb)
 * ⇄ Supabase falso em memória. Cobrem envio, recebimento e os conflitos documentados.
 */

let contador = 0;
const ANA = { id: 'ana', perfil: 'coordenadora' as const };
const CARLOS = { id: 'carlos', perfil: 'voluntario' as const };
const AGORA = new Date().toISOString();
const MES = mesReferencia();

function montar({ nuvem = true } = {}) {
  const db = new BancoLocal(`motor-${Date.now()}-${++contador}`);
  const sb = new SupabaseFalso();
  sb.sessao = { user: { id: ANA.id } };
  const conectividade = { online: signal(true) };
  TestBed.configureTestingModule({
    providers: [
      { provide: BANCO_LOCAL, useValue: db },
      {
        provide: CONFIGURACAO_APP,
        useValue: criarConfiguracao(
          nuvem
            ? { supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'chave' }
            : { supabaseUrl: '', supabaseAnonKey: '' },
        ),
      },
      { provide: ClienteSupabaseService, useValue: { habilitado: nuvem, obter: async () => sb } },
      { provide: ConectividadeService, useValue: conectividade },
    ],
  });
  const motor = TestBed.inject(MotorSincronizacaoService);
  return { db, sb, conectividade, motor };
}

function familia(id: string, cpfHash: string, extra: Partial<Familia> = {}): Familia {
  return {
    id,
    nome_responsavel: `Família ${id}`,
    nome_busca: `familia ${id}`,
    documento_cpf: '***.000.000-**',
    documento_cpf_hash: cpfHash,
    telefone_contato: null,
    bairro_referencia: 'Mangabeira IV',
    qtd_moradores: 4,
    status: 'ativo',
    criado_em: AGORA,
    atualizado_em: AGORA,
    sincronizado: false,
    ...extra,
  };
}

function entrega(id: string, familiaId: string, extra: Partial<EntregaCesta> = {}): EntregaCesta {
  return {
    id,
    familia_id: familiaId,
    voluntario_id: ANA.id,
    data_entrega: AGORA,
    mes_referencia: MES,
    observacao: null,
    sincronizado: false,
    ...extra,
  };
}

function lote(id: string, quantidade: number, extra: Partial<LoteEstoque> = {}): LoteEstoque {
  return {
    id,
    nome_item: 'Leite em Pó',
    categoria: 'pereciveis',
    quantidade_atual: quantidade,
    unidade_medida: 'un',
    data_validade: adicionarDias(hojeIso(), 4),
    data_entrada: hojeIso(),
    status_alerta: 'vermelho',
    criado_em: AGORA,
    sincronizado: false,
    ...extra,
  };
}

function baixa(id: string, loteId: string, quantidade: number): MovimentacaoEstoque {
  return {
    id,
    lote_id: loteId,
    quantidade,
    motivo: 'distribuicao',
    voluntario_id: ANA.id,
    criado_em: AGORA,
    sincronizado: false,
  };
}

function turno(
  id: string,
  voluntarioId: string,
  extra: Partial<TurnoVoluntario> = {},
): TurnoVoluntario {
  return {
    id,
    voluntario_id: voluntarioId,
    data_turno: adicionarDias(hojeIso(), 3),
    periodo: 'manha',
    funcao_alocada: 'entrega_cestas',
    confirmacao_presenca: 'pendente',
    atualizado_em: AGORA,
    sincronizado: false,
    ...extra,
  };
}

/** Inicia o motor e espera o ciclo disparado por `iniciar` terminar. */
async function iniciar(
  motor: MotorSincronizacaoService,
  usuario: { id: string; perfil: 'coordenadora' | 'voluntario' } = ANA,
) {
  await motor.iniciar(usuario);
  const ok = await motor.sincronizar();
  motor.parar();
  return ok;
}

afterEach(() => vi.useRealTimers());

describe('Motor de sincronização — estados', () => {
  it('fica desabilitado no Modo Demonstração', async () => {
    const { motor } = montar({ nuvem: false });
    expect(motor.estado()).toBe('desabilitado');
    await motor.iniciar(ANA);
    expect(await motor.sincronizar()).toBe(false);
  });

  it('não sincroniza sem usuário logado nem sem internet', async () => {
    const { motor, conectividade } = montar();
    expect(await motor.sincronizar()).toBe(false);

    conectividade.online.set(false);
    TestBed.tick();
    expect(motor.estado()).toBe('offline');
    await motor.iniciar(ANA);
    expect(await motor.sincronizar()).toBe(false);
    motor.parar();

    conectividade.online.set(true);
    TestBed.tick();
    expect(motor.estado()).toBe('ocioso');
  });

  it('ciclo completo sem pendências registra a última sincronização', async () => {
    const { motor, db } = montar();
    expect(await iniciar(motor)).toBe(true);
    expect(motor.estado()).toBe('ocioso');
    expect(motor.ultimaSincronizacao()).not.toBeNull();
    expect((await db.meta.get('ultima_sincronizacao'))?.valor).toBe(motor.ultimaSincronizacao());
  });

  it('sessão ausente → "sessao_expirada"; volta a "ocioso" ao entrar de novo', async () => {
    const { motor, sb } = montar();
    sb.sessao = null;
    expect(await iniciar(motor)).toBe(false);
    expect(motor.estado()).toBe('sessao_expirada');

    sb.sessao = { user: { id: ANA.id } };
    expect(await iniciar(motor)).toBe(true);
    expect(motor.estado()).toBe('ocioso');
  });

  it('queda de rede → "offline"; JWT inválido → "sessao_expirada"; outro erro → "erro"', async () => {
    const { motor, sb } = montar();
    sb.excecaoSessao = new TypeError('Failed to fetch');
    expect(await iniciar(motor)).toBe(false);
    expect(motor.estado()).toBe('offline');

    sb.excecaoSessao = null;
    sb.falhar((tabela) =>
      tabela === 'voluntarios' ? { code: 'PGRST301', message: 'JWT expired' } : null,
    );
    expect(await iniciar(motor)).toBe(false);
    expect(motor.estado()).toBe('sessao_expirada');

    sb.regras.length = 0;
    sb.falhar((tabela) =>
      tabela === 'voluntarios' ? { code: 'XX000', message: 'internal error' } : null,
    );
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await iniciar(motor)).toBe(false);
    expect(motor.estado()).toBe('erro');
    aviso.mockRestore();
  });

  it('ErroSessaoExpirada identifica sessão vencida', () => {
    expect(new ErroSessaoExpirada().message).toBe('SESSAO_EXPIRADA');
  });

  it('agendar dispara um único ciclo após o atraso; parar cancela', async () => {
    const { motor } = montar();
    await motor.iniciar(ANA);
    const ciclo = vi.spyOn(motor, 'sincronizar').mockResolvedValue(true);
    ciclo.mockClear();
    vi.useFakeTimers();

    motor.agendar(500);
    motor.agendar(500); // reagendar substitui o anterior
    vi.advanceTimersByTime(500);
    expect(ciclo).toHaveBeenCalledTimes(1);

    motor.agendar(500);
    motor.parar();
    vi.advanceTimersByTime(1000);
    expect(ciclo).toHaveBeenCalledTimes(1);

    motor.agendar(500); // sem usuário não agenda
    vi.advanceTimersByTime(1000);
    expect(ciclo).toHaveBeenCalledTimes(1);
  });
});

describe('Motor de sincronização — envio das pendências', () => {
  it('envia família, lote, turno, entrega e baixa, e zera as pendências', async () => {
    const { motor, db, sb } = montar();
    await db.familias.add(familia('f1', 'hash-1'));
    await db.lotes_estoque.add(lote('l1', 10)); // 12 originais − 2 de baixa offline
    await db.movimentacoes_estoque.add(baixa('m1', 'l1', 2));
    await db.voluntarios_turnos.add(turno('t1', ANA.id));
    await db.entregas_cestas.add(entrega('e1', 'f1'));
    expect(await contarPendentes(db)).toBe(5);

    expect(await iniciar(motor)).toBe(true);
    expect(sb.linhas('familias').map((f) => f['id'])).toEqual(['f1']);
    expect(sb.linhas('familias')[0]).not.toHaveProperty('nome_busca'); // campo só local
    expect(sb.linhas('lotes_estoque')[0]['quantidade_atual']).toBe(12); // saldo original
    expect(sb.linhas('movimentacoes_estoque')).toHaveLength(1);
    expect(sb.linhas('voluntarios_turnos')).toHaveLength(1);
    expect(sb.linhas('entregas_cestas')).toHaveLength(1);
    expect(await contarPendentes(db)).toBe(0);
  });

  it('coordenadora envia mudança de status de família já cadastrada', async () => {
    const { motor, db, sb } = montar();
    sb.inserir('familias', { ...familia('f1', 'hash-1'), sincronizado: true });
    await db.familias.add(
      familia('f1', 'hash-1', {
        status: 'inativo',
        atualizado_em: new Date(Date.now() + 1000).toISOString(),
      }),
    );
    await iniciar(motor);
    expect(sb.linhas('familias')[0]['status']).toBe('inativo');
  });

  it('mesmo CPF cadastrado em outro aparelho: unifica com o registro da nuvem e redireciona as entregas', async () => {
    const { motor, db, sb } = montar();
    sb.inserir('familias', { ...familia('oficial', 'hash-maria'), sincronizado: true });
    await db.familias.add(familia('copia-local', 'hash-maria'));
    await db.entregas_cestas.add(entrega('e1', 'copia-local'));

    expect(await iniciar(motor)).toBe(true);
    expect(await db.familias.get('copia-local')).toBeUndefined();
    expect((await db.entregas_cestas.get('e1'))?.familia_id).toBe('oficial');
    expect(sb.linhas('entregas_cestas')[0]['familia_id']).toBe('oficial');
  });

  it('CPF repetido sem registro encontrado ou dados recusados ficam marcados como conflito', async () => {
    const { motor, db, sb } = montar();
    await db.familias.add(familia('f-dup', 'hash-dup'));
    await db.familias.add(familia('f-ruim', 'hash-ruim'));
    sb.falhar((tabela, op, linhas) => {
      if (tabela !== 'familias' || op !== 'upsert') return null;
      if (linhas.some((l) => l['id'] === 'f-dup')) return { code: '23505', message: 'duplicate' };
      if (linhas.some((l) => l['id'] === 'f-ruim'))
        return { code: '23514', message: 'check violation' };
      return null;
    });
    await iniciar(motor);
    expect((await db.familias.get('f-dup'))?.conflito).toBe('cpf_duplicado');
    expect((await db.familias.get('f-ruim'))?.conflito).toBe('dados_recusados');
    expect(await contarPendentes(db)).toBe(0); // conflitos não travam a fila
  });

  it('2ª cesta da mesma família no mês feita em outro aparelho vira conflito visível', async () => {
    const { motor, db, sb } = montar();
    await db.familias.add(familia('f1', 'hash-1', { sincronizado: true }));
    await db.entregas_cestas.add(entrega('e-local', 'f1'));
    await db.entregas_cestas.add(entrega('e-sem-familia', 'f-apagada'));
    await db.entregas_cestas.add(entrega('e-inativa', 'f-inativa'));
    await db.entregas_cestas.add(entrega('e-ruim', 'f-ruim'));
    await db.entregas_cestas.add(entrega('e-ok', 'f-ok'));
    sb.falhar((tabela, op, linhas) => {
      if (tabela !== 'entregas_cestas' || op !== 'upsert') return null;
      if (linhas.length > 1) return { code: '23505', message: 'lote recusado' };
      const id = linhas[0]['id'];
      if (id === 'e-local') return { code: '23505', message: 'duplicate key' };
      if (id === 'e-sem-familia') return { code: '23503', message: 'foreign key' };
      if (id === 'e-inativa') return { code: 'P0001', message: 'FAMILIA_INATIVA' };
      if (id === 'e-ruim') return { code: '22001', message: 'value too long' };
      return null;
    });

    expect(await iniciar(motor)).toBe(true);
    expect((await db.entregas_cestas.get('e-local'))?.conflito).toBe('ja_atendida_no_mes');
    expect((await db.entregas_cestas.get('e-sem-familia'))?.conflito).toBe('familia_ausente');
    expect((await db.entregas_cestas.get('e-inativa'))?.conflito).toBe('familia_inativa');
    expect((await db.entregas_cestas.get('e-ruim'))?.conflito).toBe('dados_recusados');
    expect(sb.linhas('entregas_cestas').map((e) => e['id'])).toEqual(['e-ok']);
  });

  it('baixa maior que o saldo da nuvem é marcada como estoque insuficiente', async () => {
    const { motor, db, sb } = montar();
    sb.inserir('lotes_estoque', { ...lote('l1', 1), sincronizado: true });
    await db.lotes_estoque.add(lote('l1', 0, { sincronizado: true }));
    await db.movimentacoes_estoque.add(baixa('m-excesso', 'l1', 5));
    await db.movimentacoes_estoque.add(baixa('m-ruim', 'l1', -1));
    sb.falhar((tabela, op, linhas) => {
      if (tabela !== 'movimentacoes_estoque' || op !== 'upsert') return null;
      return linhas[0]['id'] === 'm-excesso'
        ? { code: 'P0001', message: 'ESTOQUE_INSUFICIENTE' }
        : { code: '23514', message: 'check violation' };
    });
    await iniciar(motor);
    // Conflitos já tratados saem do aparelho no recebimento; o saldo volta ao da nuvem.
    expect(await db.movimentacoes_estoque.count()).toBe(0);
    expect((await db.lotes_estoque.get('l1'))?.quantidade_atual).toBe(1);
  });

  it('lote recusado pelo banco fica marcado e não bloqueia os demais', async () => {
    const { motor, db, sb } = montar();
    await db.lotes_estoque.bulkAdd([lote('l-ok', 3), lote('l-ruim', 3)]);
    sb.falhar((tabela, op, linhas) =>
      tabela === 'lotes_estoque' && op === 'upsert' && linhas.some((l) => l['id'] === 'l-ruim')
        ? { code: '23514', message: 'check violation' }
        : null,
    );
    await iniciar(motor);
    expect(sb.linhas('lotes_estoque').map((l) => l['id'])).toEqual(['l-ok']);
    expect((await db.lotes_estoque.get('l-ruim'))?.conflito).toBe('dados_recusados');
  });

  it('coordenadora: exclusões de turno chegam à nuvem e alocação repetida vale a da nuvem', async () => {
    const { motor, db, sb } = montar();
    sb.inserir('voluntarios_turnos', { ...turno('t-removido', 'joana'), sincronizado: true });
    await db.meta.put({ chave: CHAVE_TURNOS_REMOVIDOS, valor: ['t-removido'] });
    await db.voluntarios_turnos.bulkAdd([turno('t-novo', 'joana'), turno('t-repetido', 'pedro')]);
    sb.falhar((tabela, op, linhas) =>
      tabela === 'voluntarios_turnos' &&
      op === 'upsert' &&
      linhas.some((l) => l['id'] === 't-repetido')
        ? { code: '23505', message: 'duplicate key' }
        : null,
    );

    expect(await iniciar(motor)).toBe(true);
    expect(sb.linhas('voluntarios_turnos').map((t) => t['id'])).toEqual(['t-novo']);
    expect(await db.voluntarios_turnos.get('t-repetido')).toBeUndefined();
    expect(await db.meta.get(CHAVE_TURNOS_REMOVIDOS)).toBeUndefined();
  });

  it('voluntário só envia a própria confirmação de presença', async () => {
    const { motor, db, sb } = montar();
    sb.sessao = { user: { id: CARLOS.id } };
    sb.inserir(
      'voluntarios_turnos',
      { ...turno('t-carlos', CARLOS.id), sincronizado: true },
      { ...turno('t-joana', 'joana'), sincronizado: true },
    );
    await db.voluntarios_turnos.bulkAdd([
      turno('t-carlos', CARLOS.id, { confirmacao_presenca: 'confirmado' }),
      turno('t-joana', 'joana', { confirmacao_presenca: 'ausente' }),
    ]);
    await db.meta.put({ chave: CHAVE_TURNOS_REMOVIDOS, valor: ['t-joana'] });

    await iniciar(motor, CARLOS);
    const nuvem = Object.fromEntries(
      sb.linhas('voluntarios_turnos').map((t) => [t['id'], t['confirmacao_presenca']]),
    );
    expect(nuvem).toEqual({ 't-carlos': 'confirmado', 't-joana': 'pendente' });
    expect(sb.chamadas.some((c) => c.operacao === 'delete')).toBe(false);
  });

  it('erro de conexão no meio do envio interrompe o ciclo e preserva as pendências', async () => {
    const { motor, db, sb } = montar();
    await db.familias.add(familia('f1', 'hash-1'));
    sb.falhar((tabela) => (tabela === 'familias' ? { message: 'Failed to fetch' } : null));
    expect(await iniciar(motor)).toBe(false);
    expect(motor.estado()).toBe('offline');
    expect(await contarPendentes(db)).toBe(1);
  });
});

describe('Motor de sincronização — recebimento do estado da nuvem', () => {
  it('traz voluntários, famílias, entregas, lotes e turnos, preservando pendências locais', async () => {
    const { motor, db, sb } = montar();
    sb.inserir('voluntarios', {
      id: ANA.id,
      nome_completo: 'Ana Paula Silva',
      perfil_acesso: 'coordenadora',
      ativo: true,
    });
    await db.voluntarios.add({
      id: 'removido',
      nome_completo: 'Ex-voluntário',
      perfil_acesso: 'voluntario',
      ativo: true,
      sincronizado: true,
    });

    const {
      nome_busca: _n,
      conflito: _c,
      ...linhaFamilia
    } = familia('f-nuvem', 'hash-n', { nome_responsavel: 'Severina Oliveira Santos' });
    sb.inserir('familias', linhaFamilia);
    sb.inserir('entregas_cestas', { ...entrega('e-nuvem', 'f-nuvem'), sincronizado: true });
    sb.inserir('lotes_estoque', { ...lote('l-nuvem', 30), sincronizado: true });
    sb.inserir('voluntarios_turnos', { ...turno('t-nuvem', ANA.id), sincronizado: true });

    // Edição local ainda não enviada não pode ser sobrescrita (o envio falha de propósito).
    await db.lotes_estoque.add(lote('l-nuvem', 30, { sincronizado: true }));
    await db.movimentacoes_estoque.add(baixa('m-pendente', 'l-nuvem', 4));
    sb.falhar((tabela, op) =>
      tabela === 'movimentacoes_estoque' && op === 'upsert'
        ? { code: '23514', message: 'x' }
        : null,
    );
    // Turno sincronizado que foi excluído na nuvem deve sumir do aparelho.
    await db.voluntarios_turnos.add(turno('t-excluido', ANA.id, { sincronizado: true }));

    expect(await iniciar(motor)).toBe(true);
    expect((await db.voluntarios.toArray()).map((v) => v.id)).toEqual([ANA.id]);
    const severina = await db.familias.get('f-nuvem');
    expect(severina).toMatchObject({
      nome_busca: 'severina oliveira santos',
      sincronizado: true,
      conflito: null,
    });
    expect(await db.entregas_cestas.get('e-nuvem')).toMatchObject({ sincronizado: true });
    expect(await db.voluntarios_turnos.get('t-nuvem')).toMatchObject({ sincronizado: true });
    expect(await db.voluntarios_turnos.get('t-excluido')).toBeUndefined();
    expect((await db.lotes_estoque.get('l-nuvem'))?.quantidade_atual).toBe(30);
  });

  it('pendências locais não são sobrescritas pelo recebimento', async () => {
    const { motor, db, sb } = montar();
    const {
      nome_busca: _n,
      conflito: _c,
      ...linha
    } = familia('f1', 'hash-1', { nome_responsavel: 'Nome da Nuvem' });
    sb.inserir('familias', linha);
    sb.inserir('entregas_cestas', { ...entrega('e1', 'f1'), observacao: 'nuvem' });
    sb.inserir('voluntarios_turnos', { ...turno('t1', ANA.id), confirmacao_presenca: 'ausente' });
    sb.inserir('lotes_estoque', { ...lote('l1', 50) });
    await db.familias.add(familia('f1', 'hash-1', { nome_responsavel: 'Nome Local' }));
    await db.entregas_cestas.add(entrega('e1', 'f1', { observacao: 'local' }));
    await db.voluntarios_turnos.add(turno('t1', ANA.id, { confirmacao_presenca: 'confirmado' }));
    await db.lotes_estoque.add(lote('l1', 7));
    // Todo envio falha por conteúdo: os registros ficam em conflito ou pendentes e o recebimento roda.
    sb.falhar((_tabela, op) => (op === 'upsert' ? { code: '23514', message: 'recusado' } : null));

    await iniciar(motor);
    expect((await db.familias.get('f1'))?.nome_responsavel).toBe('Nome Local');
    expect((await db.lotes_estoque.get('l1'))?.quantidade_atual).toBe(7);
  });

  it('família recebida com CPF já existente localmente sob outro id é unificada', async () => {
    const { motor, db, sb } = montar();
    const { nome_busca: _n, conflito: _c, ...linha } = familia('oficial', 'hash-x');
    sb.inserir('familias', linha);
    await db.familias.add(familia('antiga', 'hash-x', { sincronizado: true }));
    await db.entregas_cestas.add(entrega('e1', 'antiga', { sincronizado: true }));

    await iniciar(motor);
    expect(await db.familias.get('antiga')).toBeUndefined();
    expect(await db.familias.get('oficial')).toBeDefined();
    expect((await db.entregas_cestas.get('e1'))?.familia_id).toBe('oficial');
  });

  it('busca todas as páginas quando a nuvem tem mais de 1000 linhas', async () => {
    const { motor, db, sb } = montar();
    for (let i = 0; i < 1001; i++) {
      sb.inserir('voluntarios', {
        id: `v${String(i).padStart(4, '0')}`,
        nome_completo: `V ${i}`,
        perfil_acesso: 'voluntario',
        ativo: true,
      });
    }
    await iniciar(motor);
    expect(await db.voluntarios.count()).toBe(1001);
  });
});

describe('SincronizacaoService (fachada para o selo da Tela 1)', () => {
  it('expõe estado, pendências e o texto do selo, e sincroniza sob demanda', async () => {
    const { db } = montar();
    await db.familias.add(familia('f1', 'hash-1'));
    const servico = TestBed.inject(SincronizacaoService);
    expect(servico.modoDemonstracao).toBe(false);
    expect(servico.online()).toBe(true);

    await new Promise((r) => setTimeout(r, 30));
    TestBed.tick();
    expect(servico.pendentes()).toBe(1);
    expect(servico.selo().texto).toBe('Online — 1 registro aguardando sincronização');

    await TestBed.inject(MotorSincronizacaoService).iniciar(ANA);
    expect(await servico.sincronizarAgora()).toBe(true);
    TestBed.inject(MotorSincronizacaoService).parar();
    expect(servico.ultimaSincronizacao()).not.toBeNull();
  });
});
