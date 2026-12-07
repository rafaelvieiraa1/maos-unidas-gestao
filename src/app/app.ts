import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { SwUpdate, type VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
import { Avisos } from './shared/components/avisos';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Avisos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a href="#conteudo" class="sr-only-focavel" (click)="pularParaConteudo($event)">Pular para o conteúdo</a>

    @if (novaVersao()) {
      <div class="bg-marca-900 px-4 py-2 text-white" role="status">
        <div class="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2">
          <span class="font-semibold">Nova versão do aplicativo disponível.</span>
          <button type="button" class="min-h-11 rounded-xl border-2 border-white px-4 font-semibold" (click)="atualizar()">
            Atualizar agora
          </button>
        </div>
      </div>
    }

    <main id="conteudo" tabindex="-1">
      <router-outlet />
    </main>

    <app-avisos />
  `,
})
export class App {
  private readonly router = inject(Router);
  private readonly sw = inject(SwUpdate);
  protected readonly novaVersao = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);

    // Acessibilidade: a cada troca de tela o foco vai para o título (h1), anunciado pelo leitor de tela.
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(() => {
        setTimeout(() => {
          const titulo = document.querySelector<HTMLElement>('#conteudo h1');
          titulo?.focus({ preventScroll: true });
          window.scrollTo({ top: 0 });
        });
      });

    if (this.sw.isEnabled) {
      this.sw.versionUpdates
        .pipe(
          filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'),
          takeUntilDestroyed(destroyRef),
        )
        .subscribe(() => this.novaVersao.set(true));
    }
  }

  protected pularParaConteudo(evento: Event): void {
    evento.preventDefault();
    document.querySelector<HTMLElement>('#conteudo h1, #conteudo')?.focus();
  }

  protected atualizar(): void {
    document.location.reload();
  }
}
