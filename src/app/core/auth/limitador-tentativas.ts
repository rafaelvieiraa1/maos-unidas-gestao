/**
 * Limitador de tentativas de login no aparelho (complementa o rate limiting do Supabase Auth).
 * Após 5 falhas seguidas bloqueia por 30 s, dobrando a cada nova falha (máx. 15 min).
 */
export const MAXIMO_FALHAS_SEM_BLOQUEIO = 5;
const BLOQUEIO_BASE_MS = 30_000;
const BLOQUEIO_MAXIMO_MS = 15 * 60_000;

interface EstadoLimitador {
  falhas: number;
  bloqueadoAte: number;
}

export class LimitadorTentativas {
  constructor(
    private readonly armazenamento: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null = typeof localStorage ===
    'undefined'
      ? null
      : localStorage,
    private readonly agora: () => number = () => Date.now(),
    private readonly chave = 'mug-login-tentativas',
  ) {}

  private ler(): EstadoLimitador {
    try {
      const bruto = this.armazenamento?.getItem(this.chave);
      const estado = bruto ? (JSON.parse(bruto) as Partial<EstadoLimitador>) : {};
      return { falhas: Number(estado.falhas) || 0, bloqueadoAte: Number(estado.bloqueadoAte) || 0 };
    } catch {
      return { falhas: 0, bloqueadoAte: 0 };
    }
  }

  private gravar(estado: EstadoLimitador): void {
    this.armazenamento?.setItem(this.chave, JSON.stringify(estado));
  }

  /** Segundos que faltam para liberar novas tentativas (0 = liberado). */
  segundosRestantes(): number {
    const restante = this.ler().bloqueadoAte - this.agora();
    return restante > 0 ? Math.ceil(restante / 1000) : 0;
  }

  registrarFalha(): void {
    const estado = this.ler();
    estado.falhas += 1;
    if (estado.falhas >= MAXIMO_FALHAS_SEM_BLOQUEIO) {
      const expoente = estado.falhas - MAXIMO_FALHAS_SEM_BLOQUEIO;
      const duracao = Math.min(BLOQUEIO_BASE_MS * 2 ** expoente, BLOQUEIO_MAXIMO_MS);
      estado.bloqueadoAte = this.agora() + duracao;
    }
    this.gravar(estado);
  }

  registrarSucesso(): void {
    this.armazenamento?.removeItem(this.chave);
  }
}
