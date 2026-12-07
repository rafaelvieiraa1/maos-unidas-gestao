import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import type { Familia, StatusFamilia } from '../../models';
import { BANCO_LOCAL } from '../banco-local';
import { observar } from './observar';

@Injectable({ providedIn: 'root' })
export class FamiliaRepository {
  private readonly db = inject(BANCO_LOCAL);

  observarTodas(): Observable<Familia[]> {
    return observar(() => this.db.familias.orderBy('nome_busca').toArray());
  }

  porId(id: string): Promise<Familia | undefined> {
    return this.db.familias.get(id);
  }

  porHashCpf(hash: string): Promise<Familia | undefined> {
    return this.db.familias.where('documento_cpf_hash').equals(hash).first();
  }

  async inserir(familia: Familia): Promise<void> {
    await this.db.familias.add({ ...familia, sincronizado: false });
  }

  async atualizarStatus(id: string, status: StatusFamilia, atualizadoEm: string): Promise<void> {
    await this.db.familias.update(id, { status, atualizado_em: atualizadoEm, sincronizado: false });
  }
}
