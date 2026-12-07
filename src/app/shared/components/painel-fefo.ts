import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ROTULO_CATEGORIA, ROTULO_UNIDADE, type LoteFefo, type StatusAlerta } from '../../core/models';
import { EstoqueService } from '../../core/services/estoque.service';
import { formatarDataBr } from '../../core/utils/datas';
import type { NomeIcone } from './icone';
import { SeloStatus, TIPO_POR_ALERTA } from './selo-status';

const ICONE_ALERTA: Record<StatusAlerta, NomeIcone> = { vermelho: 'alerta', verde: 'ok', amarelo: 'atencao' };
const PRIORIDADE: Record<StatusAlerta, string> = {
  vermelho: 'Prioridade máxima',
  amarelo: 'Atenção',
  verde: 'Normal',
};
const BORDA: Record<StatusAlerta, string> = {
  vermelho: 'border-l-perigo-borda',
  amarelo: 'border-l-atencao-borda',
  verde: 'border-l-sucesso-borda',
};

/** Lista FEFO de lotes (menor validade primeiro) com alertas multimodais (RF03). */
@Component({
  selector: 'app-painel-fefo',
  imports: [SeloStatus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (lotes().length === 0) {
      <p class="cartao text-gray-700">Nenhum lote com saldo no estoque.</p>
    } @else {
      <ol class="flex flex-col gap-3" [attr.aria-label]="rotuloLista()">
        @for (lote of lotes(); track lote.id; let i = $index) {
          <li class="cartao border-l-8" [class]="borda[lote.status_alerta]">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <p class="text-lg font-bold">
                <span class="sr-only">{{ i + 1 }}º a sair: </span>
                {{ lote.nome_item }} ({{ lote.quantidade_atual }} {{ unidade[lote.unidade_medida] }})
              </p>
              <app-selo-status
                [tipo]="tipoPorAlerta[lote.status_alerta]"
                [icone]="iconeAlerta[lote.status_alerta]"
                [texto]="lote.rotulo_validade"
                [prefixoLeitor]="prioridade[lote.status_alerta]"
              />
            </div>
            @if (detalhado()) {
              <dl class="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-base text-gray-700 sm:grid-cols-3">
                <div><dt class="inline font-semibold">Validade: </dt><dd class="inline">{{ data(lote.data_validade) }}</dd></div>
                <div><dt class="inline font-semibold">Entrada: </dt><dd class="inline">{{ data(lote.data_entrada) }}</dd></div>
                <div><dt class="inline font-semibold">Categoria: </dt><dd class="inline">{{ categoria[lote.categoria] }}</dd></div>
              </dl>
              @if (!lote.sincronizado) {
                <p class="mt-1 text-sm text-gray-700">Salvo neste aparelho — aguardando sincronização.</p>
              }
              <button type="button" class="botao-secundario mt-3" (click)="darBaixa.emit(lote)">
                Dar baixa em {{ lote.nome_item }}
              </button>
            }
          </li>
        }
      </ol>
      @if (restantes() > 0) {
        <p class="mt-3 text-base text-gray-700">E mais {{ restantes() }} lote(s) com validade posterior.</p>
      }
    }
  `,
})
export class PainelFefo {
  private readonly estoque = inject(EstoqueService);

  /** Quantos lotes exibir (0 = todos). */
  readonly limite = input(0);
  /** Exibe datas, categoria e o botão "Dar baixa". */
  readonly detalhado = input(false);
  /** Lista já filtrada (opcional); por padrão usa todos os lotes com saldo. */
  readonly filtrados = input<LoteFefo[] | null>(null);
  readonly darBaixa = output<LoteFefo>();

  private readonly base = computed(() => this.filtrados() ?? this.estoque.lotesFefo());
  protected readonly lotes = computed(() => (this.limite() > 0 ? this.base().slice(0, this.limite()) : this.base()));
  protected readonly restantes = computed(() => this.base().length - this.lotes().length);
  protected readonly rotuloLista = computed(
    () => `Lotes em ordem de validade, ${this.base().length} no total. Retire primeiro os do topo.`,
  );

  protected readonly tipoPorAlerta = TIPO_POR_ALERTA;
  protected readonly iconeAlerta = ICONE_ALERTA;
  protected readonly prioridade = PRIORIDADE;
  protected readonly borda = BORDA;
  protected readonly unidade = ROTULO_UNIDADE;
  protected readonly categoria = ROTULO_CATEGORIA;
  protected readonly data = formatarDataBr;
}
