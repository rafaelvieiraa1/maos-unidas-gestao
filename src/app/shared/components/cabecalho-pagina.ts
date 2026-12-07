import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from './icone';

/** Cabeçalho padrão das telas internas: "← Voltar" + título (h1 recebe o foco na navegação). */
@Component({
  selector: 'app-cabecalho-pagina',
  imports: [RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-5">
      <a [routerLink]="voltarPara()" class="link-voltar -ml-2">
        <app-icone nome="voltar" />
        <span>{{ rotuloVoltar() }}</span>
      </a>
      <h1 class="mt-2 text-2xl" tabindex="-1">{{ titulo() }}</h1>
      @if (subtitulo()) {
        <p class="mt-1 text-base text-gray-700">{{ subtitulo() }}</p>
      }
    </header>
  `,
})
export class CabecalhoPagina {
  readonly titulo = input.required<string>();
  readonly subtitulo = input<string>('');
  readonly voltarPara = input<string>('/');
  readonly rotuloVoltar = input<string>('Voltar ao Início');
}
