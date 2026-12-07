import { ehErroNegocio } from './erro-negocio';

const MENSAGEM_PADRAO = 'Algo deu errado. Tente novamente em instantes.';

function textoDoErro(erro: unknown): string {
  if (typeof erro === 'string') return erro;
  if (erro && typeof erro === 'object') {
    const e = erro as { message?: unknown; name?: unknown; code?: unknown };
    return [e.name, e.code, e.message].filter((v) => typeof v === 'string').join(' ');
  }
  return '';
}

/**
 * Converte qualquer erro (técnico ou de negócio) em uma mensagem amigável em português,
 * sem expor stack traces, SQL ou nomes de tabelas (OWASP A05).
 */
export function mensagemAmigavel(erro: unknown): string {
  if (ehErroNegocio(erro)) return erro.mensagemUsuario;

  const texto = textoDoErro(erro).toLowerCase();
  if (!texto) return MENSAGEM_PADRAO;

  if (texto.includes('crypto_indisponivel')) {
    return 'Abra o aplicativo pelo endereço seguro (https) para cadastrar com segurança.';
  }
  if (texto.includes('quotaexceeded') || texto.includes('quota')) {
    return 'Pouco espaço livre no celular. Libere espaço para continuar salvando registros.';
  }
  if (
    texto.includes('failed to fetch') ||
    texto.includes('networkerror') ||
    texto.includes('network request failed') ||
    texto.includes('load failed') ||
    texto.includes('authretryablefetcherror')
  ) {
    return 'Sem conexão com a internet. Seus registros continuam salvos neste aparelho.';
  }
  if (texto.includes('invalid login credentials') || texto.includes('invalid_credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (texto.includes('email not confirmed')) {
    return 'Este e-mail ainda não foi confirmado. Fale com a coordenação.';
  }
  if (texto.includes('rate limit') || texto.includes('too many') || texto.includes('429')) {
    return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
  }
  if (texto.includes('jwt') || texto.includes('session') || texto.includes('refresh token')) {
    return 'Sua sessão expirou. Entre novamente para continuar sincronizando.';
  }
  if (texto.includes('permission') || texto.includes('row-level security') || texto.includes('42501')) {
    return 'Você não tem permissão para esta ação.';
  }
  if (texto.includes('constrainterror') || texto.includes('23505') || texto.includes('duplicate')) {
    return 'Este registro já existe.';
  }
  if (texto.includes('chunkloaderror') || texto.includes('dynamically imported module')) {
    return 'Não foi possível abrir esta tela sem internet. Conecte-se uma vez para baixar o aplicativo completo.';
  }
  return MENSAGEM_PADRAO;
}

/** Indica falha de rede (para tratar como "offline" e não como erro). */
export function ehErroDeRede(erro: unknown): boolean {
  const texto = textoDoErro(erro).toLowerCase();
  return (
    texto.includes('failed to fetch') ||
    texto.includes('networkerror') ||
    texto.includes('network request failed') ||
    texto.includes('load failed') ||
    texto.includes('authretryablefetcherror') ||
    texto.includes('fetch failed')
  );
}
