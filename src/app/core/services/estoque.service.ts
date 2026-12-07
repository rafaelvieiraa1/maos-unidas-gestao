import { Injectable, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../auth/auth.service';
import { LoteRepository } from '../data/repositorios/lote.repository';
import { ErroNegocio } from '../errors/erro-negocio';
import {
  CATEGORIAS_LOTE,
  MOTIVOS_BAIXA,
  UNIDADES_MEDIDA,
  type LoteEstoque,
  type LoteFefo,
  type MotivoBaixa,
  type NovoLote,
} from '../models';
import { ehDataIsoValida, formatarDataBr } from '../utils/datas';
import { contemHtml, limparTexto } from '../utils/texto';
import { gerarUuid } from '../utils/uuid';
import { calcularStatusAlerta, loteQueVenceAntes, ordenarFefo, paraLoteFefo, resumirAlertas } from './estoque.regras';
import { RelogioService } from './relogio.service';

export const QUANTIDADE_MAXIMA_LOTE = 100_000;

/** Regras do estoque (RF03): cadastro e baixa de lotes, ordenação FEFO e faixas de alerta. */
@Injectable({ providedIn: 'root' })
export class EstoqueService {
  private readonly repo = inject(LoteRepository);
  private readonly relogio = inject(RelogioService);
  private readonly auth = inject(AuthService);

  private readonly lotes = toSignal(this.repo.observarComSaldo(), { initialValue: [] as LoteEstoque[] });

  /** Lotes com saldo em ordem FEFO, com status de alerta recalculado para hoje. */
  readonly lotesFefo = computed<LoteFefo[]>(() => {
    const hoje = this.relogio.hoje();
    return ordenarFefo(this.lotes()).map((l) => paraLoteFefo(l, hoje));
  });

  readonly resumo = computed(() => resumirAlertas(this.lotesFefo()));

  constructor() {
    // Mantém o campo persistido `status_alerta` coerente com a data atual.
    effect(() => {
      const desatualizados = this.lotesFefo()
        .filter((l) => l.status_alerta !== this.lotes().find((o) => o.id === l.id)?.status_alerta)
        .map((l) => ({ id: l.id, status_alerta: l.status_alerta }));
      if (desatualizados.length) untracked(() => void this.repo.atualizarStatusAlerta(desatualizados));
    });
  }

  async cadastrarLote(dados: NovoLote): Promise<LoteEstoque> {
    const hoje = this.relogio.hoje();
    const nome = limparTexto(dados.nome_item);
    if (nome.length < 2 || nome.length > 80) {
      throw new ErroNegocio('nome_item_invalido', 'Informe o nome do item (2 a 80 letras).');
    }
    if (contemHtml(nome)) throw new ErroNegocio('texto_invalido', 'O nome do item não pode conter os sinais < ou >.');
    if (!CATEGORIAS_LOTE.includes(dados.categoria)) throw new ErroNegocio('categoria_invalida', 'Escolha a categoria.');
    if (!UNIDADES_MEDIDA.includes(dados.unidade_medida)) throw new ErroNegocio('unidade_invalida', 'Escolha a unidade.');
    if (!Number.isInteger(dados.quantidade) || dados.quantidade < 1 || dados.quantidade > QUANTIDADE_MAXIMA_LOTE) {
      throw new ErroNegocio('quantidade_invalida', 'A quantidade deve ser um número inteiro maior que zero.');
    }
    if (!ehDataIsoValida(dados.data_validade)) {
      throw new ErroNegocio('validade_obrigatoria', 'A data de validade é obrigatória.');
    }
    if (!ehDataIsoValida(dados.data_entrada) || dados.data_entrada > hoje) {
      throw new ErroNegocio('entrada_invalida', 'A data de entrada não pode ser no futuro.');
    }
    if (dados.data_validade < hoje) {
      throw new ErroNegocio(
        'lote_vencido',
        `Este lote venceu em ${formatarDataBr(dados.data_validade)} e não pode entrar no estoque. Separe-o para descarte.`,
      );
    }

    const lote: LoteEstoque = {
      id: gerarUuid(),
      nome_item: nome,
      categoria: dados.categoria,
      quantidade_atual: dados.quantidade,
      unidade_medida: dados.unidade_medida,
      data_validade: dados.data_validade,
      data_entrada: dados.data_entrada,
      status_alerta: calcularStatusAlerta(dados.data_validade, hoje),
      criado_em: new Date().toISOString(),
      sincronizado: false,
      conflito: null,
    };
    await this.repo.inserir(lote);
    return lote;
  }

  /** Lote do mesmo item que vence antes (deveria sair primeiro pela regra FEFO). */
  loteQueDeveSairAntes(loteId: string): LoteFefo | undefined {
    const lista = this.lotesFefo();
    const lote = lista.find((l) => l.id === loteId);
    return lote ? loteQueVenceAntes(lote, lista) : undefined;
  }

  async darBaixa(loteId: string, quantidade: number, motivo: MotivoBaixa): Promise<LoteEstoque> {
    const usuario = this.auth.usuario();
    if (!usuario) throw new ErroNegocio('sem_sessao', 'Entre novamente para continuar.');
    if (!MOTIVOS_BAIXA.includes(motivo)) throw new ErroNegocio('motivo_invalido', 'Escolha o motivo da baixa.');
    if (!Number.isInteger(quantidade) || quantidade < 1) {
      throw new ErroNegocio('quantidade_invalida', 'Informe uma quantidade inteira maior que zero.');
    }

    const resultado = await this.repo.aplicarBaixa({
      id: gerarUuid(),
      lote_id: loteId,
      quantidade,
      motivo,
      voluntario_id: usuario.id,
      criado_em: new Date().toISOString(),
      sincronizado: false,
      conflito: null,
    });

    if (!resultado.aplicada) {
      if (resultado.motivo === 'quantidade_insuficiente' && resultado.lote) {
        throw new ErroNegocio(
          'quantidade_insuficiente',
          `Só há ${resultado.lote.quantidade_atual} ${resultado.lote.unidade_medida} neste lote.`,
        );
      }
      throw new ErroNegocio('lote_inexistente', 'Lote não encontrado. Atualize a tela e tente de novo.');
    }
    return resultado.lote;
  }
}
