import type { GrupoTurno, SituacaoEquipe, TurnoVoluntario, Voluntario } from '../models';

/** Tamanho de equipe esperado por função em cada turno (evita falta ou excesso no galpão). */
export const MINIMO_CONFIRMADOS = 3;
export const MAXIMO_CONFIRMADOS = 8;

export function situacaoEquipe(confirmados: number): SituacaoEquipe {
  if (confirmados < MINIMO_CONFIRMADOS) return 'falta';
  if (confirmados > MAXIMO_CONFIRMADOS) return 'excesso';
  return 'adequada';
}

const ORDEM_PERIODO = { manha: 0, tarde: 1 } as const;
const ORDEM_CONFIRMACAO = { confirmado: 0, pendente: 1, ausente: 2 } as const;

/** Agrupa as alocações por (data, período, função), em ordem cronológica. */
export function agruparTurnos(turnos: readonly TurnoVoluntario[], voluntarios: readonly Voluntario[]): GrupoTurno[] {
  const nomes = new Map(voluntarios.map((v) => [v.id, v.nome_completo]));
  const grupos = new Map<string, GrupoTurno>();

  for (const t of turnos) {
    const chave = `${t.data_turno}|${t.periodo}|${t.funcao_alocada}`;
    let grupo = grupos.get(chave);
    if (!grupo) {
      grupo = {
        chave,
        data_turno: t.data_turno,
        periodo: t.periodo,
        funcao_alocada: t.funcao_alocada,
        escalados: [],
        confirmados: 0,
        pendentes: 0,
        ausentes: 0,
        situacao: 'falta',
      };
      grupos.set(chave, grupo);
    }
    grupo.escalados.push({ ...t, nome_voluntario: nomes.get(t.voluntario_id) ?? 'Voluntário' });
    if (t.confirmacao_presenca === 'confirmado') grupo.confirmados += 1;
    else if (t.confirmacao_presenca === 'pendente') grupo.pendentes += 1;
    else grupo.ausentes += 1;
  }

  return [...grupos.values()]
    .map((g) => ({
      ...g,
      situacao: situacaoEquipe(g.confirmados),
      escalados: g.escalados.sort(
        (a, b) =>
          ORDEM_CONFIRMACAO[a.confirmacao_presenca] - ORDEM_CONFIRMACAO[b.confirmacao_presenca] ||
          a.nome_voluntario.localeCompare(b.nome_voluntario, 'pt-BR'),
      ),
    }))
    .sort(
      (a, b) =>
        a.data_turno.localeCompare(b.data_turno) ||
        ORDEM_PERIODO[a.periodo] - ORDEM_PERIODO[b.periodo] ||
        a.funcao_alocada.localeCompare(b.funcao_alocada),
    );
}

/** Turno exibido na tela inicial: o próximo do usuário; se não houver, o próximo da equipe. */
export function grupoEmDestaque(grupos: readonly GrupoTurno[], usuarioId: string | null, hoje: string): GrupoTurno | null {
  const futuros = grupos.filter((g) => g.data_turno >= hoje);
  return futuros.find((g) => g.escalados.some((e) => e.voluntario_id === usuarioId)) ?? futuros[0] ?? null;
}
