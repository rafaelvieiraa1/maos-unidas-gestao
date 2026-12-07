import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';

let contador = 0;

/**
 * Diálogo modal acessível (role="dialog", aria-modal, foco preso, Esc fecha, foco devolvido).
 * Implementação própria em vez de <dialog> para funcionar no iOS 15.0–15.3.
 */
@Component({
  selector: 'app-dialogo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (aberto()) {
      <div class="fixed inset-0 z-40 bg-gray-900/60" aria-hidden="true" (click)="fechar.emit()"></div>
      <div
        #painel
        class="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:inset-y-0 sm:my-auto sm:h-fit sm:rounded-3xl"
        role="dialog"
        aria-modal="true"
        [attr.aria-labelledby]="idTitulo"
        [attr.aria-describedby]="descricao() ? idDescricao : null"
        (keydown)="aoTeclar($event)"
      >
        <h2 [id]="idTitulo" class="text-xl" tabindex="-1">{{ titulo() }}</h2>
        @if (descricao()) {
          <p [id]="idDescricao" class="mt-2 text-base text-gray-800">{{ descricao() }}</p>
        }
        <div class="mt-4">
          <ng-content />
        </div>
      </div>
    }
  `,
})
export class Dialogo {
  readonly aberto = input(false);
  readonly titulo = input.required<string>();
  readonly descricao = input('');
  readonly fechar = output<void>();

  protected readonly idTitulo = `dialogo-titulo-${++contador}`;
  protected readonly idDescricao = `dialogo-descricao-${contador}`;
  private readonly painel = viewChild<ElementRef<HTMLElement>>('painel');
  private focoAnterior: HTMLElement | null = null;

  constructor() {
    afterRenderEffect(() => {
      const aberto = this.aberto();
      const painel = this.painel()?.nativeElement;
      untracked(() => {
        if (aberto && painel && !painel.contains(document.activeElement)) {
          this.focoAnterior = document.activeElement as HTMLElement | null;
          const primeiro = this.focaveis(painel)[0] ?? painel.querySelector<HTMLElement>('h2');
          primeiro?.focus();
        } else if (!aberto && this.focoAnterior) {
          this.focoAnterior.focus();
          this.focoAnterior = null;
        }
      });
    });
  }

  private focaveis(painel: HTMLElement): HTMLElement[] {
    return Array.from(
      painel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
  }

  protected aoTeclar(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      this.fechar.emit();
      return;
    }
    if (evento.key !== 'Tab') return;
    const painel = this.painel()?.nativeElement;
    if (!painel) return;
    const lista = this.focaveis(painel);
    if (lista.length === 0) return;
    const primeiro = lista[0];
    const ultimo = lista[lista.length - 1];
    if (evento.shiftKey && document.activeElement === primeiro) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }
}
