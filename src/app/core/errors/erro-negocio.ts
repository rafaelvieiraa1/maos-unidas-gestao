/**
 * Erro de regra de negócio com mensagem pronta para o usuário (português simples).
 * Nunca carrega detalhes técnicos (nomes de tabelas, SQL, stack trace).
 */
export class ErroNegocio extends Error {
  constructor(
    readonly codigo: string,
    readonly mensagemUsuario: string,
  ) {
    super(mensagemUsuario);
    this.name = 'ErroNegocio';
  }
}

export function ehErroNegocio(erro: unknown): erro is ErroNegocio {
  return erro instanceof ErroNegocio;
}
