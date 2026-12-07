import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { StatusAlerta } from '../../core/models';
import { Icone, type NomeIcone } from './icone';

export type TipoSelo = 'sucesso' | 'atencao' | 'perigo' | 'info' | 'neutro';

const ICONE_PADRAO: Record<TipoSelo, NomeIcone> = {
  sucesso: 'ok',
  atencao: 'atencao',
  perigo: 'alerta',
  info: 'info',
  neutro: 'info',
};

const CLASSES: Record<TipoSelo, string> = {
  sucesso: 'border-sucesso-borda bg-sucesso-fundo text-sucesso-texto',
  atencao: 'border-atencao-borda bg-atencao-fundo text-atencao-texto',
  perigo: 'border-perigo-borda bg-perigo-fundo text-perigo-texto',
  info: 'border-info-borda bg-info-fundo text-info-texto',
  neutro: 'border-neutro-borda bg-neutro-fundo text-neutro-texto',
};

/** Mapeia a faixa FEFO para o tipo visual (cor + ícone + texto). */
export const TIPO_POR_ALERTA: Record<StatusAlerta, TipoSelo> = {
  vermelho: 'perigo',
  amarelo: 'atencao',
  verde: 'sucesso',
};

/**
 * Selo multimodal (RNF04): COR + ÍCONE GEOMÉTRICO + TEXTO EXPLÍCITO.
 * A informação nunca depende só da cor.
 */
@Component({
  selector: 'app-selo-status',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex max-w-full' },
  template: `
    <span
      class="inline-flex max-w-full items-center gap-1.5 rounded-full border-2 px-3 py-1 text-base leading-snug font-semibold"
      [class]="classes()"
    >
      <app-icone [nome]="iconeFinal()" tamanho="p" />
      <!-- Quebra palavras longas ("Coordenadora") no zoom de 200% em vez de criar rolagem horizontal. -->
      <span class="min-w-0 [overflow-wrap:anywhere]">
        @if (prefixoLeitor()) {
          <span class="sr-only">{{ prefixoLeitor() }}: </span>
        }
        {{ texto() }}
      </span>
    </span>
  `,
})
export class SeloStatus {
  readonly tipo = input.required<TipoSelo>();
  readonly texto = input.required<string>();
  readonly icone = input<NomeIcone | null>(null);
  /** Contexto extra só para leitores de tela (ex.: "Prioridade máxima"). */
  readonly prefixoLeitor = input<string>('');

  protected readonly iconeFinal = computed(() => this.icone() ?? ICONE_PADRAO[this.tipo()]);
  protected readonly classes = computed(() => CLASSES[this.tipo()]);
}
