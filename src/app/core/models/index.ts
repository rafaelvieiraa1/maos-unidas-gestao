/**
 * Modelos de domínio — espelham as tabelas do PostgreSQL (Supabase) e do IndexedDB (Dexie).
 * Campos marcados como "somente local" não existem no servidor.
 */

/** Campos de controle de sincronização presentes em todo registro local. */
export interface RegistroSincronizavel {
  id: string;
  /** `false` enquanto o registro só existe neste aparelho. */
  sincronizado: boolean;
  /** Somente local: motivo de um conflito detectado na sincronização. */
  conflito?: string | null;
}

// ---------------------------------------------------------------- Famílias (RF01)

export type StatusFamilia = 'ativo' | 'inativo';

export interface Familia extends RegistroSincronizavel {
  nome_responsavel: string;
  /** CPF mascarado para exibição, ex.: `***.482.914-**`. */
  documento_cpf: string;
  /** Hash PBKDF2 do CPF completo — chave de unicidade (UNIQUE). */
  documento_cpf_hash: string;
  telefone_contato: string | null;
  bairro_referencia: string;
  qtd_moradores: number;
  status: StatusFamilia;
  criado_em: string;
  atualizado_em: string;
  /** Somente local: nome normalizado (sem acento/minúsculo) para busca rápida. */
  nome_busca: string;
}

export interface NovaFamilia {
  nome_responsavel: string;
  cpf: string;
  telefone_contato?: string | null;
  bairro_referencia: string;
  qtd_moradores: number;
}

// ---------------------------------------------------------------- Entregas (RF02)

export interface EntregaCesta extends RegistroSincronizavel {
  familia_id: string;
  voluntario_id: string;
  /** ISO 8601 com hora (TIMESTAMPTZ). */
  data_entrega: string;
  /** `AAAA-MM` — chave da trava mensal UNIQUE (familia_id, mes_referencia). */
  mes_referencia: string;
  observacao: string | null;
}

export type MotivoBloqueio = 'ja_atendida' | 'familia_inativa' | 'familia_inexistente';

export type ResultadoEntrega =
  | { tipo: 'aprovada'; familia: Familia; entrega: EntregaCesta }
  | { tipo: 'bloqueada'; motivo: MotivoBloqueio; familia: Familia | null; entregaExistente: EntregaCesta | null };

// ---------------------------------------------------------------- Estoque (RF03)

export const CATEGORIAS_LOTE = ['graos', 'enlatados', 'pereciveis', 'higiene', 'outros'] as const;
export type CategoriaLote = (typeof CATEGORIAS_LOTE)[number];

export const UNIDADES_MEDIDA = ['kg', 'un', 'litro', 'pacote'] as const;
export type UnidadeMedida = (typeof UNIDADES_MEDIDA)[number];

export type StatusAlerta = 'verde' | 'amarelo' | 'vermelho';

export interface LoteEstoque extends RegistroSincronizavel {
  nome_item: string;
  categoria: CategoriaLote;
  quantidade_atual: number;
  unidade_medida: UnidadeMedida;
  /** `AAAA-MM-DD` */
  data_validade: string;
  /** `AAAA-MM-DD` */
  data_entrada: string;
  status_alerta: StatusAlerta;
  criado_em: string;
}

export interface NovoLote {
  nome_item: string;
  categoria: CategoriaLote;
  quantidade: number;
  unidade_medida: UnidadeMedida;
  data_validade: string;
  data_entrada: string;
}

export const MOTIVOS_BAIXA = ['distribuicao', 'descarte_vencido', 'ajuste'] as const;
export type MotivoBaixa = (typeof MOTIVOS_BAIXA)[number];

/** Baixa de estoque registrada como movimento (evita conflito de quantidade entre aparelhos offline). */
export interface MovimentacaoEstoque extends RegistroSincronizavel {
  lote_id: string;
  quantidade: number;
  motivo: MotivoBaixa;
  voluntario_id: string;
  criado_em: string;
}

/** Lote com campos calculados para exibição FEFO. */
export interface LoteFefo extends LoteEstoque {
  dias_para_vencer: number;
  rotulo_validade: string;
}

// ---------------------------------------------------------------- Voluntários e escala (RF04)

export type PerfilAcesso = 'coordenadora' | 'voluntario';

export interface Voluntario {
  /** Igual ao `auth.users.id` do Supabase Auth. */
  id: string;
  nome_completo: string;
  perfil_acesso: PerfilAcesso;
  ativo: boolean;
  sincronizado: boolean;
}

export type Periodo = 'manha' | 'tarde';
export type FuncaoAlocada = 'triagem_estoque' | 'entrega_cestas';
export type ConfirmacaoPresenca = 'confirmado' | 'pendente' | 'ausente';

export interface TurnoVoluntario extends RegistroSincronizavel {
  voluntario_id: string;
  /** `AAAA-MM-DD` */
  data_turno: string;
  periodo: Periodo;
  funcao_alocada: FuncaoAlocada;
  confirmacao_presenca: ConfirmacaoPresenca;
  atualizado_em: string;
}

export interface NovoTurno {
  voluntario_ids: string[];
  data_turno: string;
  periodo: Periodo;
  funcao_alocada: FuncaoAlocada;
}

export type SituacaoEquipe = 'falta' | 'adequada' | 'excesso';

export interface TurnoComVoluntario extends TurnoVoluntario {
  nome_voluntario: string;
}

export interface GrupoTurno {
  chave: string;
  data_turno: string;
  periodo: Periodo;
  funcao_alocada: FuncaoAlocada;
  escalados: TurnoComVoluntario[];
  confirmados: number;
  pendentes: number;
  ausentes: number;
  situacao: SituacaoEquipe;
}

// ---------------------------------------------------------------- Rótulos para a interface

export const ROTULO_CATEGORIA: Record<CategoriaLote, string> = {
  graos: 'Grãos',
  enlatados: 'Enlatados',
  pereciveis: 'Perecíveis',
  higiene: 'Higiene',
  outros: 'Outros',
};

export const ROTULO_UNIDADE: Record<UnidadeMedida, string> = {
  kg: 'kg',
  un: 'un',
  litro: 'litros',
  pacote: 'pacotes',
};

export const ROTULO_MOTIVO_BAIXA: Record<MotivoBaixa, string> = {
  distribuicao: 'Distribuição em cesta',
  descarte_vencido: 'Descarte por vencimento',
  ajuste: 'Ajuste de inventário',
};

export const ROTULO_PERFIL: Record<PerfilAcesso, string> = {
  coordenadora: 'Coordenadora',
  voluntario: 'Voluntário',
};

export const ROTULO_PERIODO: Record<Periodo, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
};

export const HORARIO_PERIODO: Record<Periodo, string> = {
  manha: '08h às 12h',
  tarde: '13h às 17h',
};

export const ROTULO_FUNCAO: Record<FuncaoAlocada, string> = {
  triagem_estoque: 'Triagem de Estoque',
  entrega_cestas: 'Entrega de Cestas',
};

export const ROTULO_CONFIRMACAO: Record<ConfirmacaoPresenca, string> = {
  confirmado: 'Confirmado',
  pendente: 'Pendente',
  ausente: 'Ausente',
};
