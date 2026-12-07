import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type NomeIcone =
  | 'ok'
  | 'atencao'
  | 'alerta'
  | 'bloqueado'
  | 'info'
  | 'sem-sinal'
  | 'nuvem-ok'
  | 'sincronizando'
  | 'cadeado'
  | 'voltar'
  | 'sair'
  | 'cesta'
  | 'caixa'
  | 'calendario'
  | 'pessoas'
  | 'mais'
  | 'menos'
  | 'busca'
  | 'relogio'
  | 'seta-direita'
  | 'olho'
  | 'olho-fechado'
  | 'fechar'
  | 'lixeira'
  | 'casa';

/**
 * Ícones geométricos em SVG (sem dependências). Formas diferentes para cada nível
 * de alerta — círculo (ok), triângulo (atenção), octógono (alerta) — para não depender da cor.
 * Sem `rotulo` o ícone é decorativo (`aria-hidden`); com `rotulo` vira `role="img"`.
 */
@Component({
  selector: 'app-icone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0',
    '[attr.aria-hidden]': 'rotulo() ? null : "true"',
    '[attr.role]': 'rotulo() ? "img" : null',
    '[attr.aria-label]': 'rotulo() || null',
  },
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.25"
      stroke-linecap="round"
      stroke-linejoin="round"
      focusable="false"
      [attr.width]="tamanhoPx()"
      [attr.height]="tamanhoPx()"
    >
      @switch (nome()) {
        @case ('ok') {
          <circle cx="12" cy="12" r="9.5" />
          <path d="m7.5 12.5 3 3 6-6.5" />
        }
        @case ('atencao') {
          <path d="M10.3 3.6 1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0Z" />
          <path d="M12 9v4.5" />
          <path d="M12 17.2h.01" />
        }
        @case ('alerta') {
          <path d="M8.2 2.5h7.6l5.7 5.7v7.6l-5.7 5.7H8.2l-5.7-5.7V8.2Z" />
          <path d="M12 7.5v5.5" />
          <path d="M12 16.6h.01" />
        }
        @case ('bloqueado') {
          <circle cx="12" cy="12" r="9.5" />
          <path d="m8.5 8.5 7 7m0-7-7 7" />
        }
        @case ('info') {
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 11v5.5" />
          <path d="M12 7.6h.01" />
        }
        @case ('sem-sinal') {
          <path d="M2 2l20 20" />
          <path d="M8.5 16.4a5 5 0 0 1 7 0" />
          <path d="M5 12.9a10 10 0 0 1 5.2-2.7" />
          <path d="M19 12.9a10 10 0 0 0-2.3-1.6" />
          <path d="M2 8.8a15 15 0 0 1 4.2-2.6" />
          <path d="M22 8.8A15 15 0 0 0 11.3 4.9" />
          <path d="M12 20h.01" />
        }
        @case ('nuvem-ok') {
          <path d="M17.5 19H7a5 5 0 1 1 .9-9.9A6 6 0 0 1 19.5 11 4 4 0 0 1 17.5 19Z" />
          <path d="m9 14 2 2 4-4" />
        }
        @case ('sincronizando') {
          <path d="M3 12a9 9 0 0 1 15.3-6.4L21 8" />
          <path d="M21 3v5h-5" />
          <path d="M21 12a9 9 0 0 1-15.3 6.4L3 16" />
          <path d="M8 16H3v5" />
        }
        @case ('cadeado') {
          <rect x="4" y="10.5" width="16" height="11" rx="2" />
          <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
        }
        @case ('voltar') {
          <path d="M19 12H5" />
          <path d="m11 18-6-6 6-6" />
        }
        @case ('sair') {
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="m16 17 5-5-5-5" />
          <path d="M21 12H9" />
        }
        @case ('cesta') {
          <path d="m5 11 4-7" />
          <path d="m19 11-4-7" />
          <path d="M2 11h20" />
          <path d="m3.5 11 1.6 7.4A2 2 0 0 0 7 20h10a2 2 0 0 0 1.9-1.6l1.7-7.4" />
          <path d="M9 15v1.5M15 15v1.5M12 15v1.5" />
        }
        @case ('caixa') {
          <path d="M21 8 12 3 3 8v8l9 5 9-5Z" />
          <path d="m3 8 9 5 9-5" />
          <path d="M12 13v8" />
        }
        @case ('calendario') {
          <rect x="3" y="4.5" width="18" height="17" rx="2" />
          <path d="M16 2.5v4M8 2.5v4M3 10h18" />
          <path d="m9 15.5 2 2 4-4" />
        }
        @case ('pessoas') {
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20.5a6.5 6.5 0 0 1 13 0" />
          <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
          <path d="M18.5 14.2a6.5 6.5 0 0 1 3 6.3" />
        }
        @case ('mais') {
          <path d="M12 5v14M5 12h14" />
        }
        @case ('menos') {
          <path d="M5 12h14" />
        }
        @case ('busca') {
          <circle cx="11" cy="11" r="7" />
          <path d="m20.5 20.5-4.5-4.5" />
        }
        @case ('relogio') {
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 7v5l3.5 2" />
        }
        @case ('seta-direita') {
          <path d="m9 18 6-6-6-6" />
        }
        @case ('olho') {
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        }
        @case ('olho-fechado') {
          <path d="M2 2l20 20" />
          <path d="M6.7 6.7A13 13 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.3-1.7" />
          <path d="M10 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a13 13 0 0 1-1.7 2.6" />
        }
        @case ('fechar') {
          <path d="M18 6 6 18M6 6l12 12" />
        }
        @case ('lixeira') {
          <path d="M3 6h18" />
          <path d="M8 6V4h8v2" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        }
        @case ('casa') {
          <path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
          <path d="M9 22V12h6v10" />
        }
      }
    </svg>
  `,
})
export class Icone {
  readonly nome = input.required<NomeIcone>();
  readonly rotulo = input<string>('');
  readonly tamanho = input<'p' | 'm' | 'g'>('m');
  protected readonly tamanhoPx = computed(() => ({ p: 20, m: 24, g: 32 })[this.tamanho()]);
}
