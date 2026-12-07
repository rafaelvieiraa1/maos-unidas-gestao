import type { Familia } from '../models';
import { digitosVisiveisCpf, somenteDigitos } from '../utils/cpf';
import { normalizarBusca } from '../utils/texto';

export const MAXIMO_MORADORES = 30;
export const TAMANHO_NOME = { minimo: 3, maximo: 120 } as const;
export const TAMANHO_BAIRRO = { minimo: 2, maximo: 80 } as const;

/**
 * Busca por nome (sem acento, qualquer ordem de palavras) ou por CPF parcial.
 * Um CPF completo digitado é comparado pelos 6 dígitos centrais (os únicos guardados).
 */
export function buscarFamilias(familias: readonly Familia[], termo: string): Familia[] {
  const texto = normalizarBusca(termo);
  const digitos = somenteDigitos(termo);
  const ordenar = (lista: Familia[]) =>
    lista.sort(
      (a, b) =>
        Number(b.status === 'ativo') - Number(a.status === 'ativo') ||
        a.nome_responsavel.localeCompare(b.nome_responsavel, 'pt-BR'),
    );

  if (!texto) return ordenar([...familias]);

  if (digitos.length >= 3 && digitos.length === texto.replace(/[\s.\-*]/g, '').length) {
    const alvo = digitos.length === 11 ? digitos.slice(3, 9) : digitos;
    return ordenar(familias.filter((f) => digitosVisiveisCpf(f.documento_cpf).includes(alvo)));
  }

  const palavras = texto.split(' ').filter(Boolean);
  return ordenar(familias.filter((f) => palavras.every((p) => f.nome_busca.includes(p))));
}

/** Bairros de referência de João Pessoa sugeridos no cadastro (sem endereço completo). */
export const BAIRROS_SUGERIDOS = [
  'Mangabeira I',
  'Mangabeira II',
  'Mangabeira III',
  'Mangabeira IV',
  'Mangabeira V',
  'Mangabeira VI',
  'Mangabeira VII',
  'Mangabeira VIII',
  'Bancários',
  'Cidade Verde',
  'José Américo',
  'Valentina de Figueiredo',
  'Água Fria',
  'Costa do Sol',
] as const;
