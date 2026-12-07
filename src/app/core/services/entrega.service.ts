import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { EntregaRepository } from '../data/repositorios/entrega.repository';
import { ErroNegocio } from '../errors/erro-negocio';
import type { EntregaCesta, ResultadoEntrega } from '../models';
import { mesReferencia } from '../utils/datas';
import { contemHtml, limparTexto } from '../utils/texto';
import { gerarUuid } from '../utils/uuid';
import { MAXIMO_CARACTERES_OBSERVACAO, ultimasEntregasPorFamilia, verificarElegibilidade } from './entrega.regras';
import { RelogioService } from './relogio.service';

/** Registro de entrega de cesta com trava mensal (RF02), funcionando offline. */
@Injectable({ providedIn: 'root' })
export class EntregaService {
  private readonly repo = inject(EntregaRepository);
  private readonly auth = inject(AuthService);
  private readonly relogio = inject(RelogioService);

  private readonly entregas = toSignal(this.repo.observarTodas(), { initialValue: [] as EntregaCesta[] });

  readonly ultimaEntregaPorFamilia = computed(() => ultimasEntregasPorFamilia(this.entregas()));
  readonly mesAtual = this.relogio.mesAtual;
  readonly conflitos = toSignal(this.repo.observarConflitos(), { initialValue: [] as EntregaCesta[] });

  /** Resultado da última tentativa — exibido na Tela 3. */
  readonly ultimoResultado = signal<ResultadoEntrega | null>(null);

  /** A família já foi atendida no mês corrente? */
  jaAtendidaNoMes(familiaId: string): boolean {
    return this.ultimaEntregaPorFamilia().get(familiaId)?.mes_referencia === this.mesAtual();
  }

  observarEntrega(id: string): Observable<EntregaCesta | undefined> {
    return this.repo.observarPorId(id);
  }

  async registrarEntrega(familiaId: string, observacaoInformada?: string | null): Promise<ResultadoEntrega> {
    const usuario = this.auth.usuario();
    if (!usuario) throw new ErroNegocio('sem_sessao', 'Entre novamente para registrar entregas.');

    const observacao = limparTexto(observacaoInformada) || null;
    if (observacao && contemHtml(observacao)) {
      throw new ErroNegocio('texto_invalido', 'A observação não pode conter os sinais < ou >.');
    }
    if (observacao && observacao.length > MAXIMO_CARACTERES_OBSERVACAO) {
      throw new ErroNegocio('observacao_longa', `A observação pode ter no máximo ${MAXIMO_CARACTERES_OBSERVACAO} caracteres.`);
    }

    const agora = new Date();
    const entrega: EntregaCesta = {
      id: gerarUuid(),
      familia_id: familiaId,
      voluntario_id: usuario.id,
      data_entrega: agora.toISOString(),
      mes_referencia: mesReferencia(agora),
      observacao,
      sincronizado: false,
      conflito: null,
    };

    const r = await this.repo.inserirComTravaMensal(entrega);
    let resultado: ResultadoEntrega;
    if (r.inserida) {
      resultado = { tipo: 'aprovada', familia: r.familia, entrega };
    } else {
      const familia = r.motivo === 'familia_inexistente' ? null : r.familia;
      const existente = r.motivo === 'ja_atendida' ? r.existente : null;
      // A mesma regra pura usada nos testes confirma o motivo do bloqueio.
      const elegibilidade = verificarElegibilidade(familia, existente);
      resultado = {
        tipo: 'bloqueada',
        motivo: elegibilidade.apta ? r.motivo : elegibilidade.motivo,
        familia,
        entregaExistente: existente,
      };
    }
    this.ultimoResultado.set(resultado);
    return resultado;
  }

  /** Dá ciência de um conflito (entrega duplicada feita em outro aparelho) e o remove deste aparelho. */
  arquivarConflito(entregaId: string): Promise<void> {
    return this.repo.arquivarConflito(entregaId);
  }
}
