import type { LoteEstoque, LoteFefo, StatusAlerta } from '../models';
import { diasEntre } from '../utils/datas';
import { normalizarBusca } from '../utils/texto';

/** Faixas de alerta FEFO (RF03). */
export const LIMITE_VERMELHO_DIAS = 7;
export const LIMITE_AMARELO_DIAS = 20;

export function diasParaVencer(dataValidade: string, hoje: string): number {
  return diasEntre(hoje, dataValidade);
}

/**
 * Vermelho: vence em ≤ 7 dias (inclui vencidos) — prioridade máxima.
 * Amarelo: vence entre 8 e 20 dias — atenção.
 * Verde: vence em mais de 20 dias — normal.
 */
export function calcularStatusAlerta(dataValidade: string, hoje: string): StatusAlerta {
  const dias = diasParaVencer(dataValidade, hoje);
  if (dias <= LIMITE_VERMELHO_DIAS) return 'vermelho';
  if (dias <= LIMITE_AMARELO_DIAS) return 'amarelo';
  return 'verde';
}

export function rotuloValidade(dias: number): string {
  if (dias < 0) {
    const atraso = Math.abs(dias);
    return `Vencido há ${atraso} ${atraso === 1 ? 'dia' : 'dias'}`;
  }
  if (dias === 0) return 'Vence hoje';
  return `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/** First Expire, First Out: menor validade primeiro; empate → entrada mais antiga. */
export function ordenarFefo<T extends Pick<LoteEstoque, 'data_validade' | 'data_entrada' | 'nome_item'>>(
  lotes: readonly T[],
): T[] {
  return [...lotes].sort(
    (a, b) =>
      a.data_validade.localeCompare(b.data_validade) ||
      a.data_entrada.localeCompare(b.data_entrada) ||
      a.nome_item.localeCompare(b.nome_item, 'pt-BR'),
  );
}

export function paraLoteFefo(lote: LoteEstoque, hoje: string): LoteFefo {
  const dias = diasParaVencer(lote.data_validade, hoje);
  return {
    ...lote,
    status_alerta: calcularStatusAlerta(lote.data_validade, hoje),
    dias_para_vencer: dias,
    rotulo_validade: rotuloValidade(dias),
  };
}

/**
 * Regra FEFO na baixa: existe outro lote do MESMO item, com saldo, que vence antes?
 * Se sim, ele deveria sair primeiro.
 */
export function loteQueVenceAntes<T extends LoteEstoque>(lote: LoteEstoque, todos: readonly T[]): T | undefined {
  const nome = normalizarBusca(lote.nome_item);
  return ordenarFefo(
    todos.filter(
      (l) =>
        l.id !== lote.id &&
        l.quantidade_atual > 0 &&
        normalizarBusca(l.nome_item) === nome &&
        l.data_validade < lote.data_validade,
    ),
  )[0];
}

export interface ResumoAlertas {
  vermelho: number;
  amarelo: number;
  verde: number;
}

export function resumirAlertas(lotes: readonly Pick<LoteEstoque, 'status_alerta'>[]): ResumoAlertas {
  const resumo: ResumoAlertas = { vermelho: 0, amarelo: 0, verde: 0 };
  for (const l of lotes) resumo[l.status_alerta] += 1;
  return resumo;
}
