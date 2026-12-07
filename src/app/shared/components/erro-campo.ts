import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { mensagemErroCampo } from '../validators/validadores';
import { Icone } from './icone';

/**
 * Mensagem de erro de um campo, ligada ao input via `aria-describedby` (id).
 * Aparece depois que o campo foi tocado ou o formulário enviado.
 */
@Component({
  selector: 'app-erro-campo',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (visivel()) {
      <p [id]="id()" class="erro-campo">
        <app-icone nome="alerta" tamanho="p" class="mt-0.5" />
        <span>{{ mensagem() }}</span>
      </p>
    }
  `,
})
export class ErroCampo {
  readonly controle = input.required<AbstractControl>();
  readonly nome = input.required<string>();
  readonly id = input.required<string>();
  readonly enviado = input(false);

  protected visivel(): boolean {
    const c = this.controle();
    return c.invalid && (c.touched || this.enviado());
  }

  protected mensagem(): string {
    return mensagemErroCampo(this.controle().errors, this.nome());
  }
}

/** `aria-invalid` coerente com a exibição do erro. */
export function invalido(controle: AbstractControl, enviado: boolean): 'true' | null {
  return controle.invalid && (controle.touched || enviado) ? 'true' : null;
}
