import type { EntregaCesta, Familia, MotivoBloqueio } from '../models';

export type Elegibilidade = { apta: true } | { apta: false; motivo: MotivoBloqueio };

/**
 * Trava mensal (RF02): família ativa e sem cesta registrada no mês de referência.
 * A mesma regra é garantida no banco local (transação) e na nuvem (UNIQUE + gatilho).
 */
export function verificarElegibilidade(
  familia: Pick<Familia, 'status'> | null | undefined,
  entregaNoMes: Pick<EntregaCesta, 'mes_referencia'> | null | undefined,
): Elegibilidade {
  if (!familia) return { apta: false, motivo: 'familia_inexistente' };
  if (familia.status !== 'ativo') return { apta: false, motivo: 'familia_inativa' };
  if (entregaNoMes) return { apta: false, motivo: 'ja_atendida' };
  return { apta: true };
}

/** Última entrega válida (sem conflito) de cada família. */
export function ultimasEntregasPorFamilia(entregas: readonly EntregaCesta[]): Map<string, EntregaCesta> {
  const mapa = new Map<string, EntregaCesta>();
  for (const e of entregas) {
    if (e.conflito) continue;
    const atual = mapa.get(e.familia_id);
    if (!atual || e.data_entrega > atual.data_entrega) mapa.set(e.familia_id, e);
  }
  return mapa;
}

export const MAXIMO_CARACTERES_OBSERVACAO = 280;
