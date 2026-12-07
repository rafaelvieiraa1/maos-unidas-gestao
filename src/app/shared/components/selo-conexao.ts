import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SincronizacaoService } from '../../core/services/sincronizacao.service';
import { AvisosService } from '../../core/ui/avisos.service';
import { formatarDataBr } from '../../core/utils/datas';
import { Icone } from './icone';

const CLASSES = {
  sucesso: 'border-sucesso-borda bg-sucesso-fundo text-sucesso-texto',
  atencao: 'border-atencao-borda bg-atencao-fundo text-atencao-texto',
  perigo: 'border-perigo-borda bg-perigo-fundo text-perigo-texto',
  info: 'border-info-borda bg-info-fundo text-info-texto',
} as const;

/** Selo multimodal de conexão e sincronização (Tela 1 — mitigação de conflito offline). */
@Component({
  selector: 'app-selo-conexao',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="rounded-2xl border-2 p-3"
      [class]="classes()"
      role="status"
      aria-live="polite"
      aria-label="Status de conexão e sincronização"
    >
      <div class="flex items-start gap-3">
        <app-icone [nome]="selo().icone" class="mt-0.5" [class.animate-spin]="selo().icone === 'sincronizando' && sync.estado() === 'sincronizando'" />
        <div class="min-w-0 flex-1">
          <p class="font-semibold">{{ selo().texto }}</p>
          @if (sync.modoDemonstracao) {
            <p class="text-sm">Demonstração: nuvem não configurada — dados salvos só neste aparelho.</p>
          } @else if (ultima()) {
            <p class="text-sm">Última sincronização: {{ ultima() }}</p>
          }
        </div>
      </div>
      @if (selo().podeSincronizar) {
        <button type="button" class="botao-compacto mt-3 w-full" [disabled]="enviando()" (click)="sincronizar()">
          <app-icone nome="sincronizando" tamanho="p" />
          Sincronizar agora
        </button>
      }
      @if (selo().precisaEntrar) {
        <button type="button" class="botao-compacto mt-3 w-full" (click)="entrarNovamente()">
          <app-icone nome="cadeado" tamanho="p" />
          Entrar novamente
        </button>
      }
    </section>
  `,
})
export class SeloConexao {
  protected readonly sync = inject(SincronizacaoService);
  private readonly avisos = inject(AvisosService);
  private readonly router = inject(Router);

  protected readonly selo = this.sync.selo;
  protected readonly classes = computed(() => CLASSES[this.selo().tipo]);
  protected readonly enviando = signal(false);
  protected readonly ultima = computed(() => {
    const iso = this.sync.ultimaSincronizacao();
    if (!iso) return '';
    const d = new Date(iso);
    return `${formatarDataBr(d)} às ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
  });

  protected async sincronizar(): Promise<void> {
    this.enviando.set(true);
    try {
      const ok = await this.sync.sincronizarAgora();
      if (ok) this.avisos.sucesso('Sincronização concluída.');
      else this.avisos.atencao('Não foi possível sincronizar agora. Os dados continuam salvos no aparelho.');
    } finally {
      this.enviando.set(false);
    }
  }

  protected entrarNovamente(): void {
    void this.router.navigate(['/login'], { queryParams: { reautenticar: '1' } });
  }
}
