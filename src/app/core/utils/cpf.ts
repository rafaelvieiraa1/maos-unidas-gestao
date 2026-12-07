/**
 * Tratamento de CPF com minimização de dados (LGPD):
 * - O CPF completo NUNCA é armazenado.
 * - Guardamos a versão mascarada (`***.482.914-**`) para conferência visual e busca parcial.
 * - Para garantir a unicidade sem guardar o número, salvamos um hash PBKDF2-SHA256
 *   (100 mil iterações + sal fixo da aplicação), calculado no próprio aparelho — funciona offline.
 */

export const SAL_HASH_CPF = 'maos-unidas-gestao:cpf:v1';
export const ITERACOES_HASH_CPF = 100_000;

export function somenteDigitos(valor: string | null | undefined): string {
  return (valor ?? '').replace(/\D/g, '');
}

function calcularDigito(base: number[], pesoInicial: number): number {
  const soma = base.reduce((acc, dig, i) => acc + dig * (pesoInicial - i), 0);
  const resto = (soma * 10) % 11;
  return resto === 10 ? 0 : resto;
}

/** Valida os dígitos verificadores do CPF. */
export function validarCpf(valor: string): boolean {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const nums = cpf.split('').map(Number);
  const d1 = calcularDigito(nums.slice(0, 9), 10);
  const d2 = calcularDigito(nums.slice(0, 10), 11);
  return d1 === nums[9] && d2 === nums[10];
}

/** Completa 9 dígitos com os verificadores (útil para dados fictícios). */
export function completarCpf(base9: string): string {
  const nums = somenteDigitos(base9).slice(0, 9).split('').map(Number);
  if (nums.length !== 9) throw new Error('Informe 9 dígitos');
  nums.push(calcularDigito(nums, 10));
  nums.push(calcularDigito(nums, 11));
  return nums.join('');
}

/** Formata progressivamente enquanto digita: `123.482.914-07`. */
export function formatarCpfDigitando(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  let saida = d.slice(0, 3);
  if (d.length > 3) saida += '.' + d.slice(3, 6);
  if (d.length > 6) saida += '.' + d.slice(6, 9);
  if (d.length > 9) saida += '-' + d.slice(9, 11);
  return saida;
}

/** `12348291407` → `***.482.914-**` (exibe apenas os 6 dígitos centrais). */
export function mascararCpf(valor: string): string {
  const d = somenteDigitos(valor);
  if (d.length !== 11) throw new Error('CPF deve ter 11 dígitos');
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

/** Dígitos visíveis de um CPF mascarado (`***.482.914-**` → `482914`). */
export function digitosVisiveisCpf(mascarado: string): string {
  return somenteDigitos(mascarado);
}

function paraHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Hash irreversível (PBKDF2-SHA256) usado na restrição UNIQUE do CPF. */
export async function gerarHashCpf(valor: string): Promise<string> {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11) throw new Error('CPF deve ter 11 dígitos');
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('CRYPTO_INDISPONIVEL');
  }
  const codificador = new TextEncoder();
  const chave = await subtle.importKey('raw', codificador.encode(cpf), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: codificador.encode(SAL_HASH_CPF), iterations: ITERACOES_HASH_CPF },
    chave,
    256,
  );
  return paraHex(bits);
}

/** SHA-256 em hexadecimal (usado nas credenciais do modo demonstração). */
export async function sha256Hex(texto: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('CRYPTO_INDISPONIVEL');
  return paraHex(await subtle.digest('SHA-256', new TextEncoder().encode(texto)));
}
