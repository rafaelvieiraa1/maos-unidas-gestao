import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { mensagemAmigavel } from '../../core/errors/mensagens-erro';
import {
  CATEGORIAS_LOTE,
  MOTIVOS_BAIXA,
  ROTULO_CATEGORIA,
  ROTULO_MOTIVO_BAIXA,
  ROTULO_UNIDADE,
  type CategoriaLote,
  type LoteFefo,
  type MotivoBaixa,
} from '../../core/models';
import { LIMITE_AMARELO_DIAS, LIMITE_VERMELHO_DIAS } from '../../core/services/estoque.regras';
import { EstoqueService } from '../../core/services/estoque.service';
import { AvisosService } from '../../core/ui/avisos.service';
import { formatarDataBr } from '../../core/utils/datas';
import { normalizarBusca, pluralizar } from '../../core/utils/texto';
import { CabecalhoPagina } from '../../shared/components/cabecalho-pagina';
import { Dialogo } from '../../shared/components/dialogo';
import { Icone } from '../../shared/components/icone';
import { PainelFefo } from '../../shared/components/painel-fefo';
import { SeloStatus } from '../../shared/components/selo-status';

/** Estoque e Validades (FEFO) — RF03. */
@Component({
  selector: 'app-estoque-page',
  imports: [RouterLink, CabecalhoPagina, Icone, PainelFefo, SeloStatus, Dialogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="conteiner-pagina">
      <app-cabecalho-pagina
        titulo="Estoque e Validades (FEFO)"
        subtitulo="Primeiro que vence, primeiro que sai: retire sempre os lotes do topo da lista."
      />

      <section aria-label="Resumo dos alertas" class="mb-4 flex flex-wrap gap-2">
        <app-selo-status tipo="perigo" [texto]="resumoTexto(resumo().vermelho, 'vence em até ' + limiteVermelho + ' dias')" />
        <app-selo-status tipo="atencao" [texto]="resumoTexto(resumo().amarelo, 'vence em ' + (limiteVermelho + 1) + ' a ' + limiteAmarelo + ' dias')" />
        <app-selo-status tipo="sucesso" [texto]="resumoTexto(resumo().verde, 'com validade normal')" />
      </section>

      <a routerLink="/estoque/novo-lote" class="botao-primario mb-5">
        <app-icone nome="mais" />
        Cadastrar Novo Lote
      </a>

      <div class="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label for="busca-item" class="rotulo">Buscar item</label>
          <input
            id="busca-item"
            type="search"
            class="campo text-lg"
            autocomplete="off"
            maxlength="60"
            [value]="termo()"
            (input)="termo.set($any($event.target).value)"
          />
        </div>
        <div>
          <label for="filtro-categoria" class="rotulo">Categoria</label>
          <select id="filtro-categoria" class="campo" (change)="categoria.set($any($event.target).value)">
            <option value="">Todas</option>
            @for (c of categorias; track c) {
              <option [value]="c">{{ rotuloCategoria[c] }}</option>
            }
          </select>
        </div>
      </div>

      <p class="mb-2 font-semibold text-gray-800" aria-live="polite">{{ textoTotal() }}</p>
      <app-painel-fefo [filtrados]="filtrados()" [detalhado]="true" (darBaixa)="abrirBaixa($event)" />
    </div>

    <app-dialogo
      [aberto]="!!loteBaixa()"
      [titulo]="'Dar baixa: ' + (loteBaixa()?.nome_item ?? '')"
      [descricao]="descricaoBaixa()"
      (fechar)="fecharBaixa()"
    >
      @if (loteBaixa(); as lote) {
        <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); confirmarBaixa(lote)" novalidate>
          @if (loteAnterior(); as anterior) {
            <p class="flex gap-2 rounded-xl border-2 border-atencao-borda bg-atencao-fundo p-3 font-semibold text-atencao-texto" role="alert">
              <app-icone nome="atencao" />
              <span>
                Regra FEFO: há um lote de {{ anterior.nome_item }} que vence antes ({{ data(anterior.data_validade) }}, saldo
                {{ anterior.quantidade_atual }} {{ unidade[anterior.unidade_medida] }}). Retire primeiro aquele lote.
              </span>
            </p>
          }
          <div>
            <label for="qtd-baixa" class="rotulo">Quantidade a retirar ({{ unidade[lote.unidade_medida] }})</label>
            <input
              id="qtd-baixa"
              type="number"
              class="campo text-lg"
              inputmode="numeric"
              min="1"
              [attr.max]="lote.quantidade_atual"
              [value]="quantidade()"
              (input)="quantidade.set($any($event.target).value)"
              aria-describedby="dica-qtd-baixa"
            />
            <p id="dica-qtd-baixa" class="dica">Saldo atual: {{ lote.quantidade_atual }} {{ unidade[lote.unidade_medida] }}.</p>
          </div>
          <fieldset>
            <legend class="rotulo">Motivo</legend>
            <div class="flex flex-col gap-2">
              @for (m of motivos; track m) {
                <label class="opcao-radio">
                  <input type="radio" name="motivo" [value]="m" [checked]="motivo() === m" (change)="motivo.set(m)" />
                  {{ rotuloMotivo[m] }}
                </label>
              }
            </div>
          </fieldset>
          @if (erroBaixa()) {
            <p class="erro-campo" role="alert"><app-icone nome="alerta" tamanho="p" /> {{ erroBaixa() }}</p>
          }
          <button type="submit" class="botao-primario" [disabled]="salvando()">Confirmar baixa</button>
          <button type="button" class="botao-secundario" (click)="fecharBaixa()">Cancelar</button>
        </form>
      }
    </app-dialogo>
  `,
})
export class EstoquePage {
  private readonly estoque = inject(EstoqueService);
  private readonly avisos = inject(AvisosService);

  protected readonly categorias = CATEGORIAS_LOTE;
  protected readonly motivos = MOTIVOS_BAIXA;
  protected readonly rotuloCategoria = ROTULO_CATEGORIA;
  protected readonly rotuloMotivo = ROTULO_MOTIVO_BAIXA;
  protected readonly unidade = ROTULO_UNIDADE;
  protected readonly limiteVermelho = LIMITE_VERMELHO_DIAS;
  protected readonly limiteAmarelo = LIMITE_AMARELO_DIAS;
  protected readonly data = formatarDataBr;

  protected readonly resumo = this.estoque.resumo;
  protected readonly termo = signal('');
  protected readonly categoria = signal<CategoriaLote | ''>('');

  protected readonly filtrados = computed(() => {
    const termo = normalizarBusca(this.termo());
    const categoria = this.categoria();
    return this.estoque
      .lotesFefo()
      .filter((l) => (!categoria || l.categoria === categoria) && (!termo || normalizarBusca(l.nome_item).includes(termo)));
  });
  protected readonly textoTotal = computed(() => pluralizar(this.filtrados().length, 'lote com saldo', 'lotes com saldo'));

  // ---- Baixa
  protected readonly loteBaixa = signal<LoteFefo | null>(null);
  protected readonly quantidade = signal<string>('1');
  protected readonly motivo = signal<MotivoBaixa>('distribuicao');
  protected readonly salvando = signal(false);
  protected readonly erroBaixa = signal('');
  protected readonly loteAnterior = computed(() => {
    const lote = this.loteBaixa();
    return lote ? this.estoque.loteQueDeveSairAntes(lote.id) : undefined;
  });
  protected readonly descricaoBaixa = computed(() => {
    const l = this.loteBaixa();
    return l ? `${l.rotulo_validade} (validade ${formatarDataBr(l.data_validade)}).` : '';
  });

  protected resumoTexto(qtd: number, sufixo: string): string {
    return `${pluralizar(qtd, 'lote', 'lotes')} ${sufixo}`;
  }

  protected abrirBaixa(lote: LoteFefo): void {
    this.quantidade.set('1');
    this.motivo.set(lote.dias_para_vencer < 0 ? 'descarte_vencido' : 'distribuicao');
    this.erroBaixa.set('');
    this.loteBaixa.set(lote);
  }

  protected fecharBaixa(): void {
    this.loteBaixa.set(null);
  }

  protected async confirmarBaixa(lote: LoteFefo): Promise<void> {
    this.erroBaixa.set('');
    this.salvando.set(true);
    try {
      const qtd = Number(this.quantidade());
      const atualizado = await this.estoque.darBaixa(lote.id, qtd, this.motivo());
      this.loteBaixa.set(null);
      this.avisos.sucesso(
        atualizado.quantidade_atual > 0
          ? `Baixa registrada. Restam ${atualizado.quantidade_atual} ${ROTULO_UNIDADE[atualizado.unidade_medida]} de ${atualizado.nome_item}.`
          : `Baixa registrada. O lote de ${atualizado.nome_item} acabou.`,
      );
    } catch (e) {
      this.erroBaixa.set(mensagemAmigavel(e));
    } finally {
      this.salvando.set(false);
    }
  }
}
