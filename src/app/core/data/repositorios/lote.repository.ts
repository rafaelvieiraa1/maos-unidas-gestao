import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import type { LoteEstoque, MovimentacaoEstoque } from '../../models';
import { BANCO_LOCAL } from '../banco-local';
import { observar } from './observar';

export type ResultadoBaixa =
  | { aplicada: true; lote: LoteEstoque }
  | { aplicada: false; motivo: 'lote_inexistente' | 'quantidade_insuficiente'; lote?: LoteEstoque };

@Injectable({ providedIn: 'root' })
export class LoteRepository {
  private readonly db = inject(BANCO_LOCAL);

  /** Lotes com saldo, já em ordem FEFO (validade mais próxima primeiro). */
  observarComSaldo(): Observable<LoteEstoque[]> {
    return observar(() =>
      this.db.lotes_estoque
        .orderBy('data_validade')
        .filter((l) => l.quantidade_atual > 0)
        .toArray(),
    );
  }

  porId(id: string): Promise<LoteEstoque | undefined> {
    return this.db.lotes_estoque.get(id);
  }

  async listarComSaldo(): Promise<LoteEstoque[]> {
    return this.db.lotes_estoque
      .orderBy('data_validade')
      .filter((l) => l.quantidade_atual > 0)
      .toArray();
  }

  async inserir(lote: LoteEstoque): Promise<void> {
    await this.db.lotes_estoque.add({ ...lote, sincronizado: false });
  }

  /**
   * Registra a baixa como movimentação e desconta o saldo localmente, numa única transação.
   * Reproduz a restrição `CHECK (quantidade_atual >= 0)` do servidor.
   */
  aplicarBaixa(mov: MovimentacaoEstoque): Promise<ResultadoBaixa> {
    return this.db.transaction('rw', this.db.lotes_estoque, this.db.movimentacoes_estoque, async () => {
      const lote = await this.db.lotes_estoque.get(mov.lote_id);
      if (!lote) return { aplicada: false, motivo: 'lote_inexistente' } as const;
      if (mov.quantidade > lote.quantidade_atual) {
        return { aplicada: false, motivo: 'quantidade_insuficiente', lote } as const;
      }
      const atualizado: LoteEstoque = { ...lote, quantidade_atual: lote.quantidade_atual - mov.quantidade };
      // O saldo é derivado das movimentações: a linha do lote não precisa ser reenviada.
      await this.db.lotes_estoque.put(atualizado);
      await this.db.movimentacoes_estoque.add({ ...mov, sincronizado: false, conflito: null });
      return { aplicada: true, lote: atualizado } as const;
    });
  }

  async atualizarStatusAlerta(atualizacoes: Array<Pick<LoteEstoque, 'id' | 'status_alerta'>>): Promise<void> {
    if (atualizacoes.length === 0) return;
    await this.db.transaction('rw', this.db.lotes_estoque, async () => {
      for (const a of atualizacoes) await this.db.lotes_estoque.update(a.id, { status_alerta: a.status_alerta });
    });
  }
}
