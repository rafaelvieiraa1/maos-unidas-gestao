import { Injectable, effect, inject, isDevMode, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { Table } from 'dexie';
import { CONFIGURACAO_APP } from '../../config/app-config';
import { ehErroDeRede } from '../../errors/mensagens-erro';
import type {
  EntregaCesta,
  Familia,
  LoteEstoque,
  MovimentacaoEstoque,
  PerfilAcesso,
  RegistroSincronizavel,
  TurnoVoluntario,
} from '../../models';
import { adicionarDias, hojeIso } from '../../utils/datas';
import { BANCO_LOCAL, BancoLocal, TABELAS_SINCRONIZAVEIS } from '../banco-local';
import { ClienteSupabaseService } from '../cliente-supabase.service';
import { CHAVE_TURNOS_REMOVIDOS } from '../repositorios/escala.repository';
import { observar } from '../repositorios/observar';
import { ConectividadeService } from './conectividade.service';
import {
  COLUNAS_ENTREGA,
  COLUNAS_FAMILIA,
  COLUNAS_LOTE,
  COLUNAS_TURNO,
  COLUNAS_VOLUNTARIO,
  type LinhaFamilia,
  type LinhaVoluntario,
  deLinhaFamilia,
  paraLinhaEntrega,
  paraLinhaFamilia,
  paraLinhaLote,
  paraLinhaMovimentacao,
  paraLinhaTurno,
} from './linhas-servidor';

export type EstadoSincronizacao =
  | 'desabilitado'
  | 'offline'
  | 'ocioso'
  | 'sincronizando'
  | 'erro'
  | 'sessao_expirada';

export interface UsuarioSincronizacao {
  id: string;
  perfil: PerfilAcesso;
}

const CHAVE_ULTIMA_SINCRONIZACAO = 'ultima_sincronizacao';
const DIAS_HISTORICO_ENTREGAS = 400;
const DIAS_HISTORICO_TURNOS = 30;
const DIAS_HISTORICO_LOTES = 90;
const TAMANHO_PAGINA = 1000;

/** Códigos que indicam que UMA linha do lote foi recusada (e não a conexão inteira). */
/** Erros causados pelo conteúdo de UMA linha: marcam só aquele registro, sem travar a fila. */
const ERROS_DE_LINHA = new Set(['23505', '23503', '23502', '23514', 'P0001']);
const ehErroDeLinha = (codigo: string | undefined): boolean =>
  Boolean(codigo && (ERROS_DE_LINHA.has(codigo) || codigo.startsWith('22')));

export class ErroSessaoExpirada extends Error {
  constructor() {
    super('SESSAO_EXPIRADA');
  }
}

function ehErroDeSessao(erro: unknown): boolean {
  const e = erro as Partial<PostgrestError> & { status?: number };
  const texto = `${e?.code ?? ''} ${e?.message ?? ''}`.toLowerCase();
  return (
    erro instanceof ErroSessaoExpirada ||
    e?.status === 401 ||
    texto.includes('pgrst301') ||
    texto.includes('pgrst302') ||
    texto.includes('jwt')
  );
}

function garantir(erro: PostgrestError | null): void {
  if (erro) throw erro;
}

/** Conta registros que ainda só existem neste aparelho. */
export async function contarPendentes(db: BancoLocal): Promise<number> {
  const contagens = await Promise.all(
    TABELAS_SINCRONIZAVEIS.map((nome) =>
      (db[nome] as unknown as Table<RegistroSincronizavel, string>)
        .filter((r) => !r.sincronizado && !r.conflito)
        .count(),
    ),
  );
  const removidos = ((await db.meta.get(CHAVE_TURNOS_REMOVIDOS))?.valor as string[] | undefined)?.length ?? 0;
  return contagens.reduce((a, b) => a + b, 0) + removidos;
}

/**
 * Motor de sincronização Offline-First (camada de persistência).
 *
 * Ordem: ENVIAR pendências (respeitando chaves estrangeiras) → RECEBER o estado da nuvem.
 * Conflitos tratados:
 *  - mesma família cadastrada em 2 aparelhos (CPF igual) → unifica no registro da nuvem;
 *  - 2ª cesta da mesma família no mês (UNIQUE familia_id+mes_referencia) → marca conflito visível;
 *  - baixa maior que o saldo da nuvem → marca conflito e recarrega o saldo real;
 *  - edição concorrente de família/turno → "última escrita vence" por `atualizado_em` (gatilho no banco).
 */
@Injectable({ providedIn: 'root' })
export class MotorSincronizacaoService {
  private readonly db = inject(BANCO_LOCAL);
  private readonly supabase = inject(ClienteSupabaseService);
  private readonly conectividade = inject(ConectividadeService);
  private readonly config = inject(CONFIGURACAO_APP);

  readonly estado = signal<EstadoSincronizacao>(this.supabase.habilitado ? 'ocioso' : 'desabilitado');
  readonly ultimaSincronizacao = signal<string | null>(null);
  readonly pendentes = toSignal(observar(() => contarPendentes(this.db)), { initialValue: 0 });

  private usuario: UsuarioSincronizacao | null = null;
  private emAndamento: Promise<boolean> | null = null;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private intervalo: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Volta da conexão → sincroniza imediatamente.
    effect(() => {
      const online = this.conectividade.online();
      untracked(() => {
        if (!this.supabase.habilitado) return;
        if (!online) {
          this.estado.set('offline');
          return;
        }
        if (this.estado() === 'offline') this.estado.set('ocioso');
        this.agendar(500);
      });
    });

    // Novo registro salvo localmente → agenda envio em segundo plano.
    effect(() => {
      const pendentes = this.pendentes();
      untracked(() => {
        if (pendentes > 0) this.agendar(1500);
      });
    });
  }

  /** Inicia a sincronização para o usuário autenticado. */
  async iniciar(usuario: UsuarioSincronizacao): Promise<void> {
    this.usuario = usuario;
    const registro = await this.db.meta.get(CHAVE_ULTIMA_SINCRONIZACAO);
    this.ultimaSincronizacao.set((registro?.valor as string | undefined) ?? null);
    if (!this.supabase.habilitado) return;
    if (this.estado() === 'sessao_expirada') this.estado.set('ocioso');
    this.intervalo ??= setInterval(() => void this.sincronizar(), this.config.intervaloSincronizacaoMs);
    void this.sincronizar();
  }

  parar(): void {
    this.usuario = null;
    if (this.intervalo) clearInterval(this.intervalo);
    if (this.temporizador) clearTimeout(this.temporizador);
    this.intervalo = null;
    this.temporizador = null;
  }

  agendar(atrasoMs: number): void {
    if (!this.supabase.habilitado || !this.usuario) return;
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      this.temporizador = null;
      void this.sincronizar();
    }, atrasoMs);
  }

  /** Executa um ciclo completo. Retorna `true` se terminou sem erros. */
  sincronizar(): Promise<boolean> {
    if (!this.supabase.habilitado || !this.usuario) return Promise.resolve(false);
    if (!this.conectividade.online()) {
      this.estado.set('offline');
      return Promise.resolve(false);
    }
    this.emAndamento ??= this.executarCiclo().finally(() => (this.emAndamento = null));
    return this.emAndamento;
  }

  private async executarCiclo(): Promise<boolean> {
    this.estado.set('sincronizando');
    try {
      const sb = await this.supabase.obter();
      const { data } = await sb.auth.getSession();
      if (!data.session) throw new ErroSessaoExpirada();

      await this.enviarFamilias(sb);
      await this.enviarLotes(sb);
      await this.enviarTurnos(sb);
      await this.enviarEntregas(sb);
      await this.enviarMovimentacoes(sb);
      await this.receber(sb);

      const agora = new Date().toISOString();
      await this.db.meta.put({ chave: CHAVE_ULTIMA_SINCRONIZACAO, valor: agora });
      this.ultimaSincronizacao.set(agora);
      this.estado.set('ocioso');
      return true;
    } catch (erro) {
      if (ehErroDeRede(erro)) this.estado.set('offline');
      else if (ehErroDeSessao(erro)) this.estado.set('sessao_expirada');
      else this.estado.set('erro');
      if (isDevMode()) console.warn('[Sincronização] falhou:', erro);
      return false;
    }
  }

  // ------------------------------------------------------------------ ENVIO

  private pendentesDe<T extends RegistroSincronizavel>(tabela: Table<T, string, any>): Promise<T[]> {
    return tabela.filter((r) => !r.sincronizado && !r.conflito).toArray();
  }

  /** Marca como sincronizado apenas se o registro não mudou durante o envio. */
  private async marcarSincronizados<T extends RegistroSincronizavel>(
    tabela: Table<T, string, any>,
    enviados: T[],
    versao: (r: T) => string = () => '',
  ): Promise<void> {
    if (enviados.length === 0) return;
    const versoes = new Map(enviados.map((r) => [r.id, versao(r)]));
    await tabela
      .where('id')
      .anyOf([...versoes.keys()])
      .modify((r: T) => {
        if (!r.conflito && versao(r) === versoes.get(r.id)) r.sincronizado = true;
      });
  }

  private async enviarFamilias(sb: SupabaseClient): Promise<void> {
    const pendentes = await this.pendentesDe(this.db.familias);
    if (pendentes.length === 0) return;

    const { error } = await sb
      .from('familias')
      .upsert(pendentes.map(paraLinhaFamilia), { onConflict: 'id', ignoreDuplicates: true });
    if (error) {
      if (!ehErroDeLinha(error.code)) throw error;
      for (const f of pendentes) await this.enviarFamiliaIndividual(sb, f);
    }

    // Alterações de status feitas pela coordenação depois do cadastro.
    if (this.usuario?.perfil === 'coordenadora') {
      for (const f of pendentes.filter((p) => p.atualizado_em !== p.criado_em)) {
        const { error: erroUpdate } = await sb
          .from('familias')
          .update({ status: f.status, atualizado_em: f.atualizado_em })
          .eq('id', f.id);
        garantir(erroUpdate);
      }
    }
    await this.marcarSincronizados(this.db.familias, pendentes, (f) => f.atualizado_em);
  }

  private async enviarFamiliaIndividual(sb: SupabaseClient, familia: Familia): Promise<void> {
    const { error } = await sb
      .from('familias')
      .upsert([paraLinhaFamilia(familia)], { onConflict: 'id', ignoreDuplicates: true });
    if (!error) return;
    if (error.code !== '23505') {
      if (ehErroDeLinha(error.code)) {
        await this.db.familias.update(familia.id, { conflito: 'dados_recusados' });
        return;
      }
      throw error;
    }
    // Mesmo CPF já cadastrado por outro aparelho: unifica com o registro da nuvem.
    const { data, error: erroBusca } = await sb
      .from('familias')
      .select('id')
      .eq('documento_cpf_hash', familia.documento_cpf_hash)
      .maybeSingle();
    garantir(erroBusca);
    if (data?.id) {
      await this.db.transaction('rw', this.db.familias, this.db.entregas_cestas, () =>
        this.unificarFamilia(familia.id, data.id as string),
      );
    } else {
      await this.db.familias.update(familia.id, { conflito: 'cpf_duplicado' });
    }
  }

  /** Redireciona as entregas da família local duplicada para o registro oficial e remove a cópia. */
  private async unificarFamilia(idLocal: string, idOficial: string): Promise<void> {
    await this.db.entregas_cestas
      .where('familia_id')
      .equals(idLocal)
      .modify((e: EntregaCesta) => {
        e.familia_id = idOficial;
      });
    await this.db.familias.delete(idLocal);
  }

  private async enviarLotes(sb: SupabaseClient): Promise<void> {
    const pendentes = await this.pendentesDe(this.db.lotes_estoque);
    if (pendentes.length === 0) return;
    // O saldo enviado é o ORIGINAL: as baixas feitas offline seguem como movimentações.
    const movimentos = await this.pendentesDe(this.db.movimentacoes_estoque);
    const baixasPorLote = new Map<string, number>();
    for (const m of movimentos) baixasPorLote.set(m.lote_id, (baixasPorLote.get(m.lote_id) ?? 0) + m.quantidade);

    const linhas = pendentes.map((l) => paraLinhaLote(l, l.quantidade_atual + (baixasPorLote.get(l.id) ?? 0)));
    const { error } = await sb.from('lotes_estoque').upsert(linhas, { onConflict: 'id', ignoreDuplicates: true });
    if (error) {
      if (!ehErroDeLinha(error.code)) throw error;
      for (const [i, linha] of linhas.entries()) {
        const { error: erroLinha } = await sb
          .from('lotes_estoque')
          .upsert([linha], { onConflict: 'id', ignoreDuplicates: true });
        if (erroLinha) {
          if (!ehErroDeLinha(erroLinha.code)) throw erroLinha;
          await this.db.lotes_estoque.update(pendentes[i].id, { conflito: 'dados_recusados' });
        }
      }
    }
    await this.marcarSincronizados(this.db.lotes_estoque, pendentes);
  }

  private async enviarTurnos(sb: SupabaseClient): Promise<void> {
    const usuario = this.usuario!;
    const removidos = ((await this.db.meta.get(CHAVE_TURNOS_REMOVIDOS))?.valor as string[] | undefined) ?? [];
    if (removidos.length > 0) {
      if (usuario.perfil === 'coordenadora') {
        const { error } = await sb.from('voluntarios_turnos').delete().in('id', removidos);
        garantir(error);
      }
      await this.db.meta.delete(CHAVE_TURNOS_REMOVIDOS);
    }

    const pendentes = await this.pendentesDe(this.db.voluntarios_turnos);
    if (pendentes.length === 0) return;

    if (usuario.perfil === 'coordenadora') {
      const { error } = await sb.from('voluntarios_turnos').upsert(pendentes.map(paraLinhaTurno), { onConflict: 'id' });
      if (error) {
        if (!ehErroDeLinha(error.code)) throw error;
        for (const t of pendentes) await this.enviarTurnoIndividual(sb, t);
      }
    } else {
      // Voluntário só altera a própria confirmação de presença.
      for (const t of pendentes.filter((p) => p.voluntario_id === usuario.id)) {
        const { error } = await sb
          .from('voluntarios_turnos')
          .update({ confirmacao_presenca: t.confirmacao_presenca, atualizado_em: t.atualizado_em })
          .eq('id', t.id);
        garantir(error);
      }
    }
    await this.marcarSincronizados(this.db.voluntarios_turnos, pendentes, (t) => t.atualizado_em);
  }

  private async enviarTurnoIndividual(sb: SupabaseClient, turno: TurnoVoluntario): Promise<void> {
    const { error } = await sb.from('voluntarios_turnos').upsert([paraLinhaTurno(turno)], { onConflict: 'id' });
    if (!error) return;
    if (!ehErroDeLinha(error.code)) throw error;
    // Alocação repetida feita por outro aparelho: vale a da nuvem.
    await this.db.voluntarios_turnos.delete(turno.id);
  }

  private async enviarEntregas(sb: SupabaseClient): Promise<void> {
    const pendentes = await this.pendentesDe(this.db.entregas_cestas);
    if (pendentes.length === 0) return;
    const { error } = await sb
      .from('entregas_cestas')
      .upsert(pendentes.map(paraLinhaEntrega), { onConflict: 'id', ignoreDuplicates: true });
    if (error) {
      if (!ehErroDeLinha(error.code)) throw error;
      for (const e of pendentes) {
        const { error: erroLinha } = await sb
          .from('entregas_cestas')
          .upsert([paraLinhaEntrega(e)], { onConflict: 'id', ignoreDuplicates: true });
        if (!erroLinha) continue;
        if (!ehErroDeLinha(erroLinha.code)) throw erroLinha;
        await this.db.entregas_cestas.update(e.id, { conflito: this.motivoConflitoEntrega(erroLinha) });
      }
    }
    await this.marcarSincronizados(this.db.entregas_cestas, pendentes);
  }

  private motivoConflitoEntrega(erro: PostgrestError): string {
    if (erro.code === '23505') return 'ja_atendida_no_mes';
    if (erro.code === '23503') return 'familia_ausente';
    if (erro.message?.includes('FAMILIA_INATIVA')) return 'familia_inativa';
    return 'dados_recusados';
  }

  private async enviarMovimentacoes(sb: SupabaseClient): Promise<void> {
    const pendentes = await this.pendentesDe(this.db.movimentacoes_estoque);
    if (pendentes.length === 0) return;
    for (const m of pendentes) {
      const { error } = await sb
        .from('movimentacoes_estoque')
        .upsert([paraLinhaMovimentacao(m)], { onConflict: 'id', ignoreDuplicates: true });
      if (!error) continue;
      if (!ehErroDeLinha(error.code)) throw error;
      await this.db.movimentacoes_estoque.update(m.id, {
        conflito: error.message?.includes('ESTOQUE_INSUFICIENTE') ? 'estoque_insuficiente' : 'dados_recusados',
      });
    }
    await this.marcarSincronizados(this.db.movimentacoes_estoque, pendentes);
  }

  // ------------------------------------------------------------------ RECEBIMENTO

  /** Busca todas as páginas de uma consulta (o PostgREST limita 1000 linhas por resposta). */
  private async buscarTudo<T>(
    consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
  ): Promise<T[]> {
    const todas: T[] = [];
    for (let de = 0; ; de += TAMANHO_PAGINA) {
      const { data, error } = await consulta(de, de + TAMANHO_PAGINA - 1);
      garantir(error);
      todas.push(...(data ?? []));
      if (!data || data.length < TAMANHO_PAGINA) return todas;
    }
  }

  private async receber(sb: SupabaseClient): Promise<void> {
    const hoje = hojeIso();
    const inicioEntregas = `${adicionarDias(hoje, -DIAS_HISTORICO_ENTREGAS)}T00:00:00Z`;
    const inicioTurnos = adicionarDias(hoje, -DIAS_HISTORICO_TURNOS);
    const inicioLotes = `${adicionarDias(hoje, -DIAS_HISTORICO_LOTES)}T00:00:00Z`;

    const [voluntarios, familias, entregas, lotes, turnos] = await Promise.all([
      this.buscarTudo<LinhaVoluntario>((de, ate) =>
        sb.from('voluntarios').select(COLUNAS_VOLUNTARIO).order('id').range(de, ate),
      ),
      this.buscarTudo<Omit<LinhaFamilia, 'sincronizado'>>((de, ate) =>
        sb.from('familias').select(COLUNAS_FAMILIA).order('id').range(de, ate),
      ),
      this.buscarTudo<Omit<EntregaCesta, 'sincronizado'>>((de, ate) =>
        sb.from('entregas_cestas').select(COLUNAS_ENTREGA).gte('data_entrega', inicioEntregas).order('id').range(de, ate),
      ),
      this.buscarTudo<Omit<LoteEstoque, 'sincronizado'>>((de, ate) =>
        sb
          .from('lotes_estoque')
          .select(COLUNAS_LOTE)
          .or(`quantidade_atual.gt.0,atualizado_em.gte.${inicioLotes}`)
          .order('id')
          .range(de, ate),
      ),
      this.buscarTudo<Omit<TurnoVoluntario, 'sincronizado'>>((de, ate) =>
        sb.from('voluntarios_turnos').select(COLUNAS_TURNO).gte('data_turno', inicioTurnos).order('id').range(de, ate),
      ),
    ]);

    const db = this.db;
    await db.transaction(
      'rw',
      [db.voluntarios, db.familias, db.entregas_cestas, db.lotes_estoque, db.movimentacoes_estoque, db.voluntarios_turnos],
      async () => {
        // Voluntários: a nuvem é a fonte da verdade.
        const idsVoluntarios = new Set(voluntarios.map((v) => v.id));
        await db.voluntarios.bulkPut(voluntarios.map((v) => ({ ...v, sincronizado: true })));
        await db.voluntarios.filter((v) => !idsVoluntarios.has(v.id)).delete();

        // Famílias (preserva pendências locais e unifica CPFs repetidos).
        for (const linha of familias) {
          const local = await db.familias.get(linha.id);
          if (local && !local.sincronizado) continue;
          const mesmoCpf = await db.familias.where('documento_cpf_hash').equals(linha.documento_cpf_hash).first();
          if (mesmoCpf && mesmoCpf.id !== linha.id) await this.unificarFamilia(mesmoCpf.id, linha.id);
          await db.familias.put(deLinhaFamilia(linha));
        }

        for (const linha of entregas) {
          const local = await db.entregas_cestas.get(linha.id);
          if (local && !local.sincronizado) continue;
          await db.entregas_cestas.put({ ...linha, sincronizado: true, conflito: null });
        }

        // Lotes: saldo da nuvem menos baixas locais ainda não enviadas.
        const baixasPendentes = new Map<string, number>();
        await db.movimentacoes_estoque
          .filter((m: MovimentacaoEstoque) => !m.sincronizado && !m.conflito)
          .each((m) => baixasPendentes.set(m.lote_id, (baixasPendentes.get(m.lote_id) ?? 0) + m.quantidade));
        for (const linha of lotes) {
          const local = await db.lotes_estoque.get(linha.id);
          if (local && !local.sincronizado) continue;
          const quantidade = Math.max(0, linha.quantidade_atual - (baixasPendentes.get(linha.id) ?? 0));
          await db.lotes_estoque.put({ ...linha, quantidade_atual: quantidade, sincronizado: true, conflito: null });
        }
        // Movimentações já refletidas no saldo da nuvem não precisam ficar no aparelho.
        await db.movimentacoes_estoque.filter((m) => m.sincronizado || Boolean(m.conflito)).delete();

        // Turnos: aplica a janela recente e remove alocações excluídas na nuvem.
        const idsTurnos = new Set(turnos.map((t) => t.id));
        for (const linha of turnos) {
          const local = await db.voluntarios_turnos.get(linha.id);
          if (local && !local.sincronizado) continue;
          await db.voluntarios_turnos.put({ ...linha, sincronizado: true, conflito: null });
        }
        await db.voluntarios_turnos
          .where('data_turno')
          .aboveOrEqual(inicioTurnos)
          .filter((t) => t.sincronizado && !idsTurnos.has(t.id))
          .delete();
      },
    );
  }
}
