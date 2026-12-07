/**
 * Supabase falso em memória para os testes de integração (motor de sincronização e
 * autenticação em modo nuvem). Imita só o que o app usa do SDK: o construtor de
 * consultas do PostgREST (encadeável e "await"-ável), o Auth e a chamada de Edge Function.
 */

export type Linha = Record<string, any>;

export interface ErroFalso {
  code?: string;
  message: string;
  status?: number;
}

export type Operacao = 'select' | 'upsert' | 'update' | 'delete';

/** Regra de falha: devolve um erro para simular recusa do banco ou queda de rede. */
export type RegraFalha = (
  tabela: string,
  operacao: Operacao,
  linhas: Linha[],
) => ErroFalso | null | undefined;

export interface ChamadaRegistrada {
  tabela: string;
  operacao: Operacao;
  linhas: Linha[];
  valores?: Linha;
}

export class SupabaseFalso {
  readonly tabelas = new Map<string, Map<string, Linha>>();
  readonly chamadas: ChamadaRegistrada[] = [];
  readonly regras: RegraFalha[] = [];
  /** Restrições UNIQUE simuladas: tabela → colunas (código 23505 ao violar). */
  readonly unicos: Record<string, string[]> = { familias: ['documento_cpf_hash'] };

  sessao: { user: { id: string } } | null = null;
  erroSessao: ErroFalso | null = null;
  /** Lança exceção (ex.: queda de rede) em `getSession`. */
  excecaoSessao: Error | null = null;
  contas: Array<{ email: string; senha: string; id: string }> = [];
  saidas = 0;
  respostaFuncao: { data: unknown; error: unknown } = { data: null, error: null };

  readonly auth = {
    getSession: async () => {
      if (this.excecaoSessao) throw this.excecaoSessao;
      return { data: { session: this.sessao }, error: this.erroSessao };
    },
    signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
      if (this.excecaoSessao)
        return { data: { user: null }, error: { message: this.excecaoSessao.message } };
      const conta = this.contas.find((c) => c.email === email && c.senha === password);
      if (!conta)
        return {
          data: { user: null },
          error: { message: 'Invalid login credentials', status: 400 },
        };
      this.sessao = { user: { id: conta.id } };
      return { data: { user: { id: conta.id } }, error: null };
    },
    signOut: async () => {
      this.saidas++;
      this.sessao = null;
      return { error: null };
    },
  };

  readonly functions = {
    invoke: async (_nome: string, _opcoes: unknown) => this.respostaFuncao,
  };

  tabela(nome: string): Map<string, Linha> {
    let t = this.tabelas.get(nome);
    if (!t) this.tabelas.set(nome, (t = new Map()));
    return t;
  }

  inserir(nome: string, ...linhas: Linha[]): void {
    for (const l of linhas) this.tabela(nome).set(l['id'], { ...l });
  }

  linhas(nome: string): Linha[] {
    return [...this.tabela(nome).values()];
  }

  from(nome: string): ConsultaFalsa {
    return new ConsultaFalsa(this, nome);
  }

  falhar(regra: RegraFalha): void {
    this.regras.push(regra);
  }

  erroDe(tabela: string, operacao: Operacao, linhas: Linha[]): ErroFalso | null {
    for (const regra of this.regras) {
      const erro = regra(tabela, operacao, linhas);
      if (erro) return erro;
    }
    return null;
  }
}

class ConsultaFalsa implements PromiseLike<{ data: any; error: ErroFalso | null }> {
  private operacao: Operacao = 'select';
  private readonly filtros: Array<(l: Linha) => boolean> = [];
  private payload: Linha[] = [];
  private valores: Linha = {};
  private ignorarDuplicados = false;
  private intervalo: [number, number] | null = null;
  private unico = false;

  constructor(
    private readonly sb: SupabaseFalso,
    private readonly nome: string,
  ) {}

  select(_colunas?: string): this {
    return this;
  }

  upsert(linhas: Linha[], opcoes?: { ignoreDuplicates?: boolean }): this {
    this.operacao = 'upsert';
    this.payload = linhas;
    this.ignorarDuplicados = Boolean(opcoes?.ignoreDuplicates);
    return this;
  }

  update(valores: Linha): this {
    this.operacao = 'update';
    this.valores = valores;
    return this;
  }

  delete(): this {
    this.operacao = 'delete';
    return this;
  }

  eq(coluna: string, valor: unknown): this {
    this.filtros.push((l) => l[coluna] === valor);
    return this;
  }

  in(coluna: string, valores: unknown[]): this {
    this.filtros.push((l) => valores.includes(l[coluna]));
    return this;
  }

  gte(coluna: string, valor: string): this {
    this.filtros.push((l) => String(l[coluna]) >= valor);
    return this;
  }

  or(_expressao: string): this {
    return this;
  }

  order(_coluna: string): this {
    return this;
  }

  range(de: number, ate: number): this {
    this.intervalo = [de, ate];
    return this;
  }

  maybeSingle<T>(): PromiseLike<{ data: T | null; error: ErroFalso | null }> {
    this.unico = true;
    return this;
  }

  then<R1 = { data: any; error: ErroFalso | null }, R2 = never>(
    aoResolver?: ((valor: { data: any; error: ErroFalso | null }) => R1 | PromiseLike<R1>) | null,
    aoRejeitar?: ((motivo: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve()
      .then(() => this.executar())
      .then(aoResolver, aoRejeitar);
  }

  private executar(): { data: any; error: ErroFalso | null } {
    const tabela = this.sb.tabela(this.nome);
    this.sb.chamadas.push({
      tabela: this.nome,
      operacao: this.operacao,
      linhas: this.payload,
      valores: this.valores,
    });
    const erro = this.sb.erroDe(this.nome, this.operacao, this.payload);
    if (erro) return { data: null, error: erro };

    const filtradas = () => [...tabela.values()].filter((l) => this.filtros.every((f) => f(l)));

    switch (this.operacao) {
      case 'upsert': {
        const colunasUnicas = this.sb.unicos[this.nome] ?? [];
        for (const linha of this.payload) {
          const violacao = colunasUnicas.some((c) =>
            [...tabela.values()].some((l) => l['id'] !== linha['id'] && l[c] === linha[c]),
          );
          if (violacao)
            return { data: null, error: { code: '23505', message: 'duplicate key value' } };
        }
        for (const linha of this.payload) {
          if (tabela.has(linha['id']) && this.ignorarDuplicados) continue;
          tabela.set(linha['id'], { ...tabela.get(linha['id']), ...linha });
        }
        return { data: null, error: null };
      }
      case 'update':
        for (const l of filtradas()) tabela.set(l['id'], { ...l, ...this.valores });
        return { data: null, error: null };
      case 'delete':
        for (const l of filtradas()) tabela.delete(l['id']);
        return { data: null, error: null };
      default: {
        let dados = filtradas();
        if (this.unico) return { data: dados[0] ?? null, error: null };
        if (this.intervalo) dados = dados.slice(this.intervalo[0], this.intervalo[1] + 1);
        return { data: dados, error: null };
      }
    }
  }
}
