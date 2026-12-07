import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AvisosService, type TipoAviso } from '../../core/ui/avisos.service';
import { Icone, type NomeIcone } from './icone';

const ICONE: Record<TipoAviso, NomeIcone> = { sucesso: 'ok', erro: 'bloqueado', atencao: 'atencao', info: 'info' };
const CLASSES: Record<TipoAviso, string> = {
  sucesso: 'border-sucesso-borda bg-sucesso-fundo text-sucesso-texto',
  erro: 'border-perigo-borda bg-perigo-fundo text-perigo-texto',
  atencao: 'border-atencao-borda bg-atencao-fundo text-atencao-texto',
  info: 'border-info-borda bg-info-fundo text-info-texto',
};
const PREFIXO: Record<TipoAviso, string> = { sucesso: 'Sucesso', erro: 'Erro', atencao: 'Atenção', info: 'Aviso' };

/** Mensagens rápidas anunciadas aos leitores de tela (região aria-live). */
@Component({
  selector: 'app-avisos',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="pointer-events-none fixed inset-x-0 top-2 z-[60] mx-auto flex w-full max-w-lg flex-col gap-2 px-3"
      aria-live="polite"
      aria-atomic="false"
    >
      @for (aviso of avisos.avisos(); track aviso.id) {
        <div
          class="pointer-events-auto flex items-start gap-3 rounded-2xl border-2 p-3 shadow-lg"
          [class]="classes[aviso.tipo]"
          [attr.role]="aviso.tipo === 'erro' ? 'alert' : 'status'"
        >
          <app-icone [nome]="icone[aviso.tipo]" class="mt-0.5" />
          <p class="flex-1 font-semibold"><span class="sr-only">{{ prefixo[aviso.tipo] }}: </span>{{ aviso.mensagem }}</p>
          <button
            type="button"
            class="-m-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl"
            aria-label="Fechar mensagem"
            (click)="avisos.fechar(aviso.id)"
          >
            <app-icone nome="fechar" />
          </button>
        </div>
      }
    </div>
  `,
})
export class Avisos {
  protected readonly avisos = inject(AvisosService);
  protected readonly icone = ICONE;
  protected readonly classes = CLASSES;
  protected readonly prefixo = PREFIXO;
}
