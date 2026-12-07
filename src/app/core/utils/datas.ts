/**
 * Utilitários de data. Datas "puras" (sem hora) circulam como texto ISO `AAAA-MM-DD`
 * no fuso local do aparelho, evitando erros de fuso ao comparar validades.
 */

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const DIAS_SEMANA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

const REGEX_DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const REGEX_MES_REF = /^(\d{4})-(0[1-9]|1[0-2])$/;

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

/** Converte um `Date` para `AAAA-MM-DD` no fuso local. */
export function paraDataIso(data: Date): string {
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}

/** Data de hoje (fuso local) no formato `AAAA-MM-DD`. */
export function hojeIso(agora: Date = new Date()): string {
  return paraDataIso(agora);
}

export function ehDataIsoValida(valor: string | null | undefined): valor is string {
  if (!valor) return false;
  const m = REGEX_DATA_ISO.exec(valor);
  if (!m) return false;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(ano, mes - 1, dia);
  return d.getFullYear() === ano && d.getMonth() === mes - 1 && d.getDate() === dia;
}

/** Converte `AAAA-MM-DD` para um `Date` à meia-noite local. */
export function deDataIso(iso: string): Date {
  const m = REGEX_DATA_ISO.exec(iso);
  if (!m) throw new Error(`Data inválida: ${iso}`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function adicionarDias(iso: string, dias: number): string {
  const d = deDataIso(iso);
  d.setDate(d.getDate() + dias);
  return paraDataIso(d);
}

/** Diferença inteira em dias (`ate - de`), imune a horário de verão. */
export function diasEntre(deIso: string, ateIso: string): number {
  const [a1, m1, d1] = deIso.split('-').map(Number);
  const [a2, m2, d2] = ateIso.split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000);
}

/** Mês de referência da trava mensal (`AAAA-MM`). */
export function mesReferencia(data: Date = new Date()): string {
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}`;
}

export function ehMesReferenciaValido(valor: string): boolean {
  return REGEX_MES_REF.test(valor);
}

/** `2026-12` → `Dezembro/2026` */
export function nomeMesAno(mesRef: string): string {
  const m = REGEX_MES_REF.exec(mesRef);
  if (!m) return mesRef;
  return `${MESES[Number(m[2]) - 1]}/${m[1]}`;
}

/** Aceita `AAAA-MM-DD`, ISO com hora ou `Date` → `dd/mm/aaaa`. */
export function formatarDataBr(valor: string | Date): string {
  const d = typeof valor === 'string' ? (REGEX_DATA_ISO.test(valor) ? deDataIso(valor) : new Date(valor)) : valor;
  if (Number.isNaN(d.getTime())) return '';
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function diaDaSemana(iso: string): string {
  return DIAS_SEMANA[deDataIso(iso).getDay()];
}

/** Nome curto do dia, sem "-feira": `Sábado`, `Segunda`. */
export function diaDaSemanaCurto(iso: string): string {
  return diaDaSemana(iso).replace('-feira', '');
}

/** `Sábado, 12/12/2026` */
export function formatarDataLonga(iso: string): string {
  return `${diaDaSemana(iso)}, ${formatarDataBr(iso)}`;
}

/** Próxima data (hoje inclusive) que cai no dia da semana indicado (0 = domingo, 6 = sábado). */
export function proximoDiaDaSemana(diaSemana: number, aPartirDe: string = hojeIso()): string {
  const d = deDataIso(aPartirDe);
  const delta = (diaSemana - d.getDay() + 7) % 7;
  return adicionarDias(aPartirDe, delta);
}

/** Primeiro dia do mês da data informada (`AAAA-MM-01`). */
export function inicioDoMes(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

/** `2026-12` → `2027-01` */
export function proximoMesReferencia(mesRef: string): string {
  const [ano, mes] = mesRef.split('-').map(Number);
  return mes === 12 ? `${ano + 1}-01` : `${ano}-${doisDigitos(mes + 1)}`;
}
