import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../auth/auth.service';
import { EscalaRepository } from '../data/repositorios/escala.repository';
import { ErroNegocio } from '../errors/erro-negocio';
import type {
  ConfirmacaoPresenca,
  FuncaoAlocada,
  GrupoTurno,
  NovoTurno,
  Periodo,
  SituacaoEquipe,
  TurnoVoluntario,
  Voluntario,
} from '../models';
import { adicionarDias, ehDataIsoValida, hojeIso } from '../utils/datas';
import { gerarUuid } from '../utils/uuid';
import { agruparTurnos, grupoEmDestaque, situacaoEquipe } from './escala.regras';
import { RelogioService } from './relogio.service';

const PERIODOS: readonly Periodo[] = ['manha', 'tarde'];
const FUNCOES: readonly FuncaoAlocada[] = ['triagem_estoque', 'entrega_cestas'];

export interface ResultadoCriacaoTurnos {
  criados: number;
  jaEscalados: string[];
  situacao: SituacaoEquipe;
}

/** Agenda de turnos dos voluntários (RF04). */
@Injectable({ providedIn: 'root' })
export class EscalaService {
  private readonly repo = inject(EscalaRepository);
  private readonly auth = inject(AuthService);
  private readonly relogio = inject(RelogioService);

  private readonly turnos = toSignal(this.repo.observarTurnosDesde(adicionarDias(hojeIso(), -7)), {
    initialValue: [] as TurnoVoluntario[],
  });
  readonly voluntarios = toSignal(this.repo.observarVoluntarios(), { initialValue: [] as Voluntario[] });
  readonly voluntariosAtivos = computed(() => this.voluntarios().filter((v) => v.ativo));

  /** Turnos de hoje em diante, agrupados por dia, período e função. */
  readonly grupos = computed<GrupoTurno[]>(() => {
    const hoje = this.relogio.hoje();
    return agruparTurnos(
      this.turnos().filter((t) => t.data_turno >= hoje),
      this.voluntarios(),
    );
  });

  readonly turnoEmDestaque = computed(() =>
    grupoEmDestaque(this.grupos(), this.auth.usuario()?.id ?? null, this.relogio.hoje()),
  );

  readonly minhaAlocacaoEmDestaque = computed(() => {
    const id = this.auth.usuario()?.id;
    return this.turnoEmDestaque()?.escalados.find((e) => e.voluntario_id === id) ?? null;
  });

  async confirmarPresenca(turnoId: string): Promise<void> {
    await this.alterarConfirmacao(turnoId, 'confirmado');
  }

  async alterarConfirmacao(turnoId: string, confirmacao: ConfirmacaoPresenca): Promise<void> {
    const usuario = this.auth.usuario();
    if (!usuario) throw new ErroNegocio('sem_sessao', 'Entre novamente para continuar.');
    const turno = await this.repo.turnoPorId(turnoId);
    if (!turno) throw new ErroNegocio('turno_inexistente', 'Turno não encontrado.');

    const ehDono = turno.voluntario_id === usuario.id;
    if (!ehDono && !this.auth.ehCoordenadora()) {
      throw new ErroNegocio('sem_permissao', 'Você só pode confirmar a sua própria presença.');
    }
    if (!this.auth.ehCoordenadora() && turno.data_turno < this.relogio.hoje()) {
      throw new ErroNegocio('turno_passado', 'Este turno já aconteceu.');
    }
    if (turno.confirmacao_presenca === confirmacao) return;
    await this.repo.atualizarConfirmacao(turnoId, confirmacao, new Date().toISOString());
  }

  /** Coordenação escala um ou mais voluntários num turno (1 alocação por pessoa/data/período). */
  async criarTurnos(novo: NovoTurno): Promise<ResultadoCriacaoTurnos> {
    if (!this.auth.ehCoordenadora()) {
      throw new ErroNegocio('sem_permissao', 'Apenas a coordenação pode criar turnos.');
    }
    if (!ehDataIsoValida(novo.data_turno) || novo.data_turno < this.relogio.hoje()) {
      throw new ErroNegocio('data_invalida', 'Escolha uma data de hoje em diante.');
    }
    if (!PERIODOS.includes(novo.periodo)) throw new ErroNegocio('periodo_invalido', 'Escolha o período.');
    if (!FUNCOES.includes(novo.funcao_alocada)) throw new ErroNegocio('funcao_invalida', 'Escolha a função.');

    const ativos = new Map(this.voluntariosAtivos().map((v) => [v.id, v]));
    const ids = [...new Set(novo.voluntario_ids)].filter((id) => ativos.has(id));
    if (ids.length === 0) throw new ErroNegocio('sem_voluntarios', 'Selecione pelo menos um voluntário.');

    const agora = new Date().toISOString();
    const turnos: TurnoVoluntario[] = ids.map((voluntarioId) => ({
      id: gerarUuid(),
      voluntario_id: voluntarioId,
      data_turno: novo.data_turno,
      periodo: novo.periodo,
      funcao_alocada: novo.funcao_alocada,
      confirmacao_presenca: 'pendente',
      atualizado_em: agora,
      sincronizado: false,
      conflito: null,
    }));
    const { inseridos, duplicados } = await this.repo.inserirTurnos(turnos);

    const doPeriodo = await this.repo.turnosDoPeriodo(novo.data_turno, novo.periodo);
    const confirmados = doPeriodo.filter(
      (t) => t.funcao_alocada === novo.funcao_alocada && t.confirmacao_presenca === 'confirmado',
    ).length;

    return {
      criados: inseridos.length,
      jaEscalados: duplicados.map((d) => ativos.get(d.voluntario_id)?.nome_completo ?? 'Voluntário'),
      situacao: situacaoEquipe(confirmados),
    };
  }

  async removerTurno(turnoId: string): Promise<void> {
    if (!this.auth.ehCoordenadora()) {
      throw new ErroNegocio('sem_permissao', 'Apenas a coordenação pode remover alocações.');
    }
    const turno = await this.repo.turnoPorId(turnoId);
    if (turno) await this.repo.removerTurno(turno);
  }
}
