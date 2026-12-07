import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from '../../shared/components/icone';

@Component({
  selector: 'app-nao-encontrada-page',
  imports: [RouterLink, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="conteiner-pagina flex min-h-dvh flex-col items-center justify-center gap-4 text-center">
      <app-icone nome="info" tamanho="g" />
      <h1 class="text-2xl" tabindex="-1">Página não encontrada</h1>
      <p class="text-gray-700">O endereço acessado não existe neste aplicativo.</p>
      <a routerLink="/" class="botao-primario max-w-sm">
        <app-icone nome="casa" />
        Voltar ao Início
      </a>
    </div>
  `,
})
export class NaoEncontradaPage {}
