import { InjectionToken } from '@angular/core';
import Dexie, { type EntityTable } from 'dexie';
import type {
  EntregaCesta,
  Familia,
  LoteEstoque,
  MovimentacaoEstoque,
  TurnoVoluntario,
  Voluntario,
} from '../models';

export interface RegistroMeta {
  chave: string;
  valor: unknown;
}

export const NOME_BANCO_LOCAL = 'maos-unidas-gestao';

/**
 * Banco local (IndexedDB via Dexie). Toda operação é gravada aqui primeiro
 * (Offline-First) com `sincronizado: false` e enviada à nuvem em segundo plano.
 *
 * Observação: o IndexedDB não indexa valores booleanos, por isso `sincronizado`
 * não é índice — a contagem de pendências filtra em memória (volume pequeno).
 */
export class BancoLocal extends Dexie {
  familias!: EntityTable<Familia, 'id'>;
  entregas_cestas!: EntityTable<EntregaCesta, 'id'>;
  lotes_estoque!: EntityTable<LoteEstoque, 'id'>;
  movimentacoes_estoque!: EntityTable<MovimentacaoEstoque, 'id'>;
  voluntarios!: EntityTable<Voluntario, 'id'>;
  voluntarios_turnos!: EntityTable<TurnoVoluntario, 'id'>;
  meta!: EntityTable<RegistroMeta, 'chave'>;

  constructor(nome: string = NOME_BANCO_LOCAL) {
    super(nome);
    this.version(1).stores({
      familias: 'id, &documento_cpf_hash, nome_busca, status',
      entregas_cestas: 'id, familia_id, [familia_id+mes_referencia], mes_referencia, data_entrega',
      lotes_estoque: 'id, data_validade, categoria, nome_item',
      movimentacoes_estoque: 'id, lote_id, criado_em',
      voluntarios: 'id, perfil_acesso',
      voluntarios_turnos: 'id, voluntario_id, data_turno, [voluntario_id+data_turno+periodo]',
      meta: 'chave',
    });
  }
}

export const BANCO_LOCAL = new InjectionToken<BancoLocal>('BANCO_LOCAL', {
  providedIn: 'root',
  factory: () => new BancoLocal(),
});

/** Tabelas que carregam registros criados/alterados no aparelho. */
export const TABELAS_SINCRONIZAVEIS = [
  'familias',
  'lotes_estoque',
  'voluntarios_turnos',
  'entregas_cestas',
  'movimentacoes_estoque',
] as const;

export type TabelaSincronizavel = (typeof TABELAS_SINCRONIZAVEIS)[number];
