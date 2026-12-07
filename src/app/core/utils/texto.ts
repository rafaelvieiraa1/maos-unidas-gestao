/** Remove espaços extras nas pontas e espaços repetidos no meio. */
export function limparTexto(valor: string | null | undefined): string {
  return (valor ?? '').replace(/\s+/g, ' ').trim();
}

/** Normaliza para busca: minúsculas, sem acentos e sem espaços repetidos. */
export function normalizarBusca(valor: string | null | undefined): string {
  return limparTexto(valor)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** Detecta marcação HTML/script em campos de texto (defesa contra XSS armazenado). */
export function contemHtml(valor: string | null | undefined): boolean {
  return /[<>]/.test(valor ?? '');
}

/** `1` → `1 registro`, `2` → `2 registros`. */
export function pluralizar(qtd: number, singular: string, plural: string): string {
  return `${qtd} ${qtd === 1 ? singular : plural}`;
}

/** Formata telefone brasileiro: `(83) 98765-4321` / `(83) 3245-1234`. */
export function formatarTelefone(valor: string | null | undefined): string {
  const d = (valor ?? '').replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
