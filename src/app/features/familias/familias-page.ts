import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import type { Familia } from '../../core/models';
import { EntregaService } from '../../core/services/entrega.service';
import { FamiliaService } from '../../core/services/familia.service';
import { AvisosService } from '../../core/ui/avisos.service';
import { formatarDataBr } from '../../core/utils/datas';
import { pluralizar } from '../../core/utils/texto';
import { CabecalhoPagina } from '../../shared/components/cabecalho-pagina';
import { Dialogo } from '../../shared/components/dialogo';
import { Icone } from '../../shared/components/icone';
import { SeloStatus } from '../../shared/components/selo-status';

/** Lista de famílias. A coordenação pode ativar/inativar cadastros. */
@Component({
  selector: 'app-familias-page',
  imports: [RouterLink, CabecalhoPagina, Icone, SeloStatus, Dialogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="conteiner-pagina">
      <app-cabecalho-pagina titulo="Famílias Cadastradas" [subtitulo]="subtitulo()" />

      <a routerLink="/familias/nova" class="botao-primario mb-4">
        <app-icone nome="mais" />
        Cadastrar Nova Família
      </a>

      <div role="search" class="mb-3">
        <label for="busca" class="rotulo text-lg">Buscar família por nome ou CPF parcial</label>
        <input
          id="busca"
          type="search"
          class="campo text-lg"
          autocomplete="off"
          maxlength="60"
          [value]="termo()"
          (input)="termo.set($any($event.target).value)"
        />
      </div>
      <p class="mb-2 font-semibold text-gray-800" aria-live="polite">{{ textoTotal() }}</p>

      <ul class="flex flex-col gap-3">
        @for (f of resultados(); track f.id) {
          <li class="cartao flex flex-col gap-1.5">
            <p class="text-lg font-bold">{{ f.nome_responsavel }}</p>
            <p>CPF {{ f.documento_cpf }} · {{ f.bairro_referencia }} ({{ moradores(f) }})</p>
            @if (f.telefone_contato) {
              <p>Telefone: {{ f.telefone_contato }}</p>
            }
            <div class="flex flex-wrap gap-2">
              @if (f.status === 'ativo') {
                <app-selo-status tipo="sucesso" texto="Status: Ativa" />
              } @else {
                <app-selo-status tipo="neutro" icone="bloqueado" texto="Status: Inativa" />
              }
              @if (ultimaEntrega(f.id); as data) {
                <app-selo-status tipo="info" icone="relogio" [texto]="'Última entrega: ' + data" />
              }
            </div>
            @if (!f.sincronizado) {
              <p class="text-sm text-gray-700">Salvo neste aparelho — aguardando sincronização.</p>
            }
            @if (auth.ehCoordenadora()) {
              <button
                type="button"
                class="mt-2"
                [class]="f.status === 'ativo' ? 'botao-perigo' : 'botao-secundario'"
                (click)="pedirAlteracao(f)"
              >
                {{ f.status === 'ativo' ? 'Inativar cadastro' : 'Reativar cadastro' }}
                <span class="sr-only"> de {{ f.nome_responsavel }}</span>
              </button>
            }
          </li>
        }
      </ul>
    </div>

    <app-dialogo
      [aberto]="!!alvo()"
      [titulo]="alvo()?.status === 'ativo' ? 'Inativar cadastro?' : 'Reativar cadastro?'"
      [descricao]="descricaoDialogo()"
      (fechar)="alvo.set(null)"
    >
      <div class="flex flex-col gap-3">
        <button type="button" class="botao-primario" (click)="confirmarAlteracao()">Confirmar</button>
        <button type="button" class="botao-secundario" (click)="alvo.set(null)">Cancelar</button>
      </div>
    </app-dialogo>
  `,
})
export class FamiliasPage {
  protected readonly auth = inject(AuthService);
  private readonly familias = inject(FamiliaService);
  private readonly entregas = inject(EntregaService);
  private readonly avisos = inject(AvisosService);

  protected readonly termo = signal('');
  protected readonly alvo = signal<Familia | null>(null);
  protected readonly resultados = computed(() => this.familias.buscar(this.termo()));
  protected readonly textoTotal = computed(() =>
    pluralizar(this.resultados().length, 'família encontrada', 'famílias encontradas'),
  );
  protected readonly subtitulo = computed(() => {
    const todas = this.familias.familias();
    const ativas = todas.filter((f) => f.status === 'ativo').length;
    return `${pluralizar(ativas, 'ativa', 'ativas')} de ${todas.length} cadastradas`;
  });
  protected readonly descricaoDialogo = computed(() => {
    const f = this.alvo();
    if (!f) return '';
    return f.status === 'ativo'
      ? `${f.nome_responsavel} não poderá retirar cestas enquanto o cadastro estiver inativo. O histórico é mantido.`
      : `${f.nome_responsavel} voltará a poder retirar cestas.`;
  });

  protected moradores(f: Familia): string {
    return pluralizar(f.qtd_moradores, 'morador', 'moradores');
  }

  protected ultimaEntrega(id: string): string {
    const e = this.entregas.ultimaEntregaPorFamilia().get(id);
    return e ? formatarDataBr(e.data_entrega) : '';
  }

  protected pedirAlteracao(f: Familia): void {
    this.alvo.set(f);
  }

  protected async confirmarAlteracao(): Promise<void> {
    const f = this.alvo();
    if (!f) return;
    const novo = f.status === 'ativo' ? 'inativo' : 'ativo';
    this.alvo.set(null);
    await this.familias.alterarStatus(f.id, novo);
    this.avisos.sucesso(`Cadastro de ${f.nome_responsavel} ${novo === 'ativo' ? 'reativado' : 'inativado'}.`);
  }
}
