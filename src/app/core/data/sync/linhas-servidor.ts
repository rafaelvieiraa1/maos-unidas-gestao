import type {
  EntregaCesta,
  Familia,
  LoteEstoque,
  MovimentacaoEstoque,
  TurnoVoluntario,
  Voluntario,
} from '../../models';
import { normalizarBusca } from '../../utils/texto';

/**
 * Conversões entre registros locais (Dexie) e linhas do PostgreSQL (Supabase).
 * Campos "somente locais" (nome_busca, conflito) nunca são enviados.
 */

export type LinhaFamilia = Omit<Familia, 'nome_busca' | 'conflito'>;
export type LinhaEntrega = Omit<EntregaCesta, 'conflito'>;
export type LinhaLote = Omit<LoteEstoque, 'conflito'>;
export type LinhaMovimentacao = Omit<MovimentacaoEstoque, 'conflito'>;
export type LinhaTurno = Omit<TurnoVoluntario, 'conflito'>;
export type LinhaVoluntario = Omit<Voluntario, 'sincronizado'>;

export const COLUNAS_FAMILIA =
  'id, nome_responsavel, documento_cpf, documento_cpf_hash, telefone_contato, bairro_referencia, qtd_moradores, status, criado_em, atualizado_em';
export const COLUNAS_ENTREGA = 'id, familia_id, voluntario_id, data_entrega, mes_referencia, observacao';
export const COLUNAS_LOTE =
  'id, nome_item, categoria, quantidade_atual, unidade_medida, data_validade, data_entrada, status_alerta, criado_em';
export const COLUNAS_TURNO = 'id, voluntario_id, data_turno, periodo, funcao_alocada, confirmacao_presenca, atualizado_em';
export const COLUNAS_VOLUNTARIO = 'id, nome_completo, perfil_acesso, ativo';

export function paraLinhaFamilia(f: Familia): LinhaFamilia {
  return {
    id: f.id,
    nome_responsavel: f.nome_responsavel,
    documento_cpf: f.documento_cpf,
    documento_cpf_hash: f.documento_cpf_hash,
    telefone_contato: f.telefone_contato,
    bairro_referencia: f.bairro_referencia,
    qtd_moradores: f.qtd_moradores,
    status: f.status,
    criado_em: f.criado_em,
    atualizado_em: f.atualizado_em,
    sincronizado: true,
  };
}

export function deLinhaFamilia(l: Omit<LinhaFamilia, 'sincronizado'>): Familia {
  return { ...l, nome_busca: normalizarBusca(l.nome_responsavel), sincronizado: true, conflito: null };
}

export function paraLinhaEntrega(e: EntregaCesta): LinhaEntrega {
  return {
    id: e.id,
    familia_id: e.familia_id,
    voluntario_id: e.voluntario_id,
    data_entrega: e.data_entrega,
    mes_referencia: e.mes_referencia,
    observacao: e.observacao,
    sincronizado: true,
  };
}

export function paraLinhaLote(l: LoteEstoque, quantidadeOriginal: number): LinhaLote {
  return {
    id: l.id,
    nome_item: l.nome_item,
    categoria: l.categoria,
    quantidade_atual: quantidadeOriginal,
    unidade_medida: l.unidade_medida,
    data_validade: l.data_validade,
    data_entrada: l.data_entrada,
    status_alerta: l.status_alerta,
    criado_em: l.criado_em,
    sincronizado: true,
  };
}

export function paraLinhaMovimentacao(m: MovimentacaoEstoque): LinhaMovimentacao {
  return {
    id: m.id,
    lote_id: m.lote_id,
    quantidade: m.quantidade,
    motivo: m.motivo,
    voluntario_id: m.voluntario_id,
    criado_em: m.criado_em,
    sincronizado: true,
  };
}

export function paraLinhaTurno(t: TurnoVoluntario): LinhaTurno {
  return {
    id: t.id,
    voluntario_id: t.voluntario_id,
    data_turno: t.data_turno,
    periodo: t.periodo,
    funcao_alocada: t.funcao_alocada,
    confirmacao_presenca: t.confirmacao_presenca,
    atualizado_em: t.atualizado_em,
    sincronizado: true,
  };
}
