import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import type { ConfirmacaoPresenca, Periodo, TurnoVoluntario, Voluntario } from '../../models';
import { BANCO_LOCAL } from '../banco-local';
import { observar } from './observar';

export const CHAVE_TURNOS_REMOVIDOS = 'turnos_removidos';

@Injectable({ providedIn: 'root' })
export class EscalaRepository {
  private readonly db = inject(BANCO_LOCAL);

  observarTurnosDesde(dataIso: string): Observable<TurnoVoluntario[]> {
    return observar(() => this.db.voluntarios_turnos.where('data_turno').aboveOrEqual(dataIso).sortBy('data_turno'));
  }

  observarVoluntarios(): Observable<Voluntario[]> {
    return observar(async () => {
      const lista = await this.db.voluntarios.toArray();
      return lista.sort((a, b) => a.nome_completo.localeCompare(b.nome_completo, 'pt-BR'));
    });
  }

  voluntarioPorId(id: string): Promise<Voluntario | undefined> {
    return this.db.voluntarios.get(id);
  }

  async salvarVoluntario(voluntario: Voluntario): Promise<void> {
    await this.db.voluntarios.put(voluntario);
  }

  turnoPorId(id: string): Promise<TurnoVoluntario | undefined> {
    return this.db.voluntarios_turnos.get(id);
  }

  async buscarAlocacao(voluntarioId: string, dataTurno: string, periodo: Periodo): Promise<TurnoVoluntario | undefined> {
    return this.db.voluntarios_turnos
      .where('[voluntario_id+data_turno+periodo]')
      .equals([voluntarioId, dataTurno, periodo])
      .first();
  }

  async turnosDoPeriodo(dataTurno: string, periodo: Periodo): Promise<TurnoVoluntario[]> {
    const doDia = await this.db.voluntarios_turnos.where('data_turno').equals(dataTurno).toArray();
    return doDia.filter((t) => t.periodo === periodo);
  }

  /** Insere alocações garantindo 1 por (voluntário, data, período). Retorna as ignoradas. */
  inserirTurnos(turnos: TurnoVoluntario[]): Promise<{ inseridos: TurnoVoluntario[]; duplicados: TurnoVoluntario[] }> {
    return this.db.transaction('rw', this.db.voluntarios_turnos, async () => {
      const inseridos: TurnoVoluntario[] = [];
      const duplicados: TurnoVoluntario[] = [];
      for (const t of turnos) {
        const existe = await this.buscarAlocacao(t.voluntario_id, t.data_turno, t.periodo);
        if (existe) {
          duplicados.push(t);
          continue;
        }
        await this.db.voluntarios_turnos.add({ ...t, sincronizado: false });
        inseridos.push(t);
      }
      return { inseridos, duplicados };
    });
  }

  async atualizarConfirmacao(id: string, confirmacao: ConfirmacaoPresenca, atualizadoEm: string): Promise<void> {
    await this.db.voluntarios_turnos.update(id, {
      confirmacao_presenca: confirmacao,
      atualizado_em: atualizadoEm,
      sincronizado: false,
    });
  }

  /**
   * Remove a alocação do aparelho e guarda o id numa fila de remoções, que a
   * sincronização aplica na nuvem (remover um id inexistente lá é inofensivo).
   */
  async removerTurno(turno: TurnoVoluntario): Promise<void> {
    await this.db.transaction('rw', this.db.voluntarios_turnos, this.db.meta, async () => {
      await this.db.voluntarios_turnos.delete(turno.id);
      const registro = await this.db.meta.get(CHAVE_TURNOS_REMOVIDOS);
      const ids = new Set<string>((registro?.valor as string[] | undefined) ?? []);
      ids.add(turno.id);
      await this.db.meta.put({ chave: CHAVE_TURNOS_REMOVIDOS, valor: [...ids] });
    });
  }
}
