import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { REGEX_SENHA_FORTE } from '../../core/auth/auth.service';
import { somenteDigitos, validarCpf } from '../../core/utils/cpf';
import { ehDataIsoValida, hojeIso } from '../../core/utils/datas';
import { contemHtml } from '../../core/utils/texto';

/**
 * Validadores dos formulários reativos (1ª camada de validação — a 2ª são as
 * constraints do PostgreSQL). Mensagens em `mensagemErroCampo`.
 */
export class Validadores {
  /** Rejeita tags/sinais de HTML (defesa contra XSS armazenado). */
  static semHtml: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
    typeof c.value === 'string' && contemHtml(c.value) ? { html: true } : null;

  static cpf: ValidatorFn = (c) => {
    const d = somenteDigitos(c.value);
    if (!d) return null;
    return validarCpf(d) ? null : { cpf: true };
  };

  static telefone: ValidatorFn = (c) => {
    const d = somenteDigitos(c.value);
    if (!d) return null;
    return d.length === 10 || d.length === 11 ? null : { telefone: true };
  };

  static senhaForte: ValidatorFn = (c) =>
    !c.value || REGEX_SENHA_FORTE.test(String(c.value)) ? null : { senhaFraca: true };

  static inteiro(min: number, max: number): ValidatorFn {
    return (c) => {
      if (c.value === null || c.value === '') return null;
      const n = Number(c.value);
      if (!Number.isInteger(n)) return { inteiro: true };
      if (n < min) return { minimo: { min } };
      if (n > max) return { maximo: { max } };
      return null;
    };
  }

  static data: ValidatorFn = (c) => (!c.value || ehDataIsoValida(c.value) ? null : { data: true });

  static dataNaoFutura: ValidatorFn = (c) => (c.value && c.value > hojeIso() ? { dataFutura: true } : null);

  static dataNaoPassada: ValidatorFn = (c) => (c.value && c.value < hojeIso() ? { dataPassada: true } : null);
}

/** Mensagem amigável (português simples) para o primeiro erro de um campo. */
export function mensagemErroCampo(erros: ValidationErrors | null | undefined, nomeCampo: string): string {
  if (!erros) return '';
  if (erros['required']) return `Preencha ${nomeCampo}.`;
  if (erros['html']) return 'Não use os sinais < ou >.';
  if (erros['cpf']) return 'CPF inválido. Confira os 11 números.';
  if (erros['telefone']) return 'Telefone inválido. Use DDD + número.';
  if (erros['email']) return 'E-mail inválido.';
  if (erros['senhaFraca']) return 'A senha precisa ter 8 ou mais caracteres, com letras e números.';
  if (erros['minlength']) return `Use pelo menos ${erros['minlength'].requiredLength} caracteres.`;
  if (erros['maxlength']) return `Use no máximo ${erros['maxlength'].requiredLength} caracteres.`;
  if (erros['inteiro']) return 'Use um número inteiro.';
  if (erros['minimo']) return `O mínimo é ${erros['minimo'].min}.`;
  if (erros['maximo']) return `O máximo é ${erros['maximo'].max}.`;
  if (erros['data']) return 'Data inválida.';
  if (erros['dataFutura']) return 'A data não pode ser no futuro.';
  if (erros['dataPassada']) return 'A data não pode ser no passado.';
  return `Confira ${nomeCampo}.`;
}
