import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import type { EntregaCesta, Familia } from '../../models';
import { BANCO_LOCAL } from '../banco-local';
import { observar } from './observar';

export type ResultadoInsercaoEntrega =
  | { inserida: true; familia: Familia }
  | { inserida: false; motivo: 'familia_inexistente' }
  | { inserida: false; motivo: 'familia_inativa'; familia: Familia }
  | { inserida: false; motivo: 'ja_atendida'; familia: Familia; existente: EntregaCesta };

@Injectable({ providedIn: 'root' })
export class EntregaRepository {
  private readonly db = inject(BANCO_LOCAL);

  observarTodas(): Observable<EntregaCesta[]> {
    return observar(() => this.db.entregas_cestas.orderBy('data_entrega').reverse().toArray());
  }

  observarPorId(id: string): Observable<EntregaCesta | undefined> {
    return observar(() => this.db.entregas_cestas.get(id));
  }

  /** Entregas válidas (sem conflito) da família no mês de referência. */
  async buscarNoMes(familiaId: string, mesReferencia: string): Promise<EntregaCesta | undefined> {
    const lista = await this.db.entregas_cestas
      .where('[familia_id+mes_referencia]')
      .equals([familiaId, mesReferencia])
      .toArray();
    return lista.find((e) => !e.conflito);
  }

  /**
   * Insere a entrega dentro de uma transação local que reproduz as restrições do banco:
   * família existente e ativa + UNIQUE (familia_id, mes_referencia). Atômico mesmo com
   * dois toques rápidos no botão.
   */
  inserirComTravaMensal(entrega: EntregaCesta): Promise<ResultadoInsercaoEntrega> {
    return this.db.transaction('rw', this.db.familias, this.db.entregas_cestas, async () => {
      const familia = await this.db.familias.get(entrega.familia_id);
      if (!familia) return { inserida: false, motivo: 'familia_inexistente' } as const;
      if (familia.status !== 'ativo') return { inserida: false, motivo: 'familia_inativa', familia } as const;

      const existente = await this.buscarNoMes(entrega.familia_id, entrega.mes_referencia);
      if (existente) return { inserida: false, motivo: 'ja_atendida', familia, existente } as const;

      await this.db.entregas_cestas.add({ ...entrega, sincronizado: false, conflito: null });
      return { inserida: true, familia } as const;
    });
  }

  /** Remove do aparelho uma entrega em conflito que nunca chegou à nuvem (após ciência da equipe). */
  async arquivarConflito(id: string): Promise<void> {
    const entrega = await this.db.entregas_cestas.get(id);
    if (entrega?.conflito && !entrega.sincronizado) await this.db.entregas_cestas.delete(id);
  }

  observarConflitos(): Observable<EntregaCesta[]> {
    return observar(() => this.db.entregas_cestas.filter((e) => Boolean(e.conflito)).toArray());
  }
}
