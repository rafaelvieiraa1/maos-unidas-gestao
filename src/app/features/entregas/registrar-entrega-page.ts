import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { Familia } from '../../core/models';
import { MAXIMO_CARACTERES_OBSERVACAO } from '../../core/services/entrega.regras';
import { EntregaService } from '../../core/services/entrega.service';
import { FamiliaService } from '../../core/services/familia.service';
import { formatarDataBr, nomeMesAno, proximoMesReferencia } from '../../core/utils/datas';
import { contemHtml, pluralizar } from '../../core/utils/texto';
import { CabecalhoPagina } from '../../shared/components/cabecalho-pagina';
import { Icone } from '../../shared/components/icone';
import { SeloStatus } from '../../shared/components/selo-status';

const LIMITE_RESULTADOS = 50;

/** TELA 2 — Registrar Entrega de Cesta (RF01 busca + RF02 trava mensal). */
@Component({
  selector: 'app-registrar-entrega-page',
  imports: [RouterLink, CabecalhoPagina, Icone, SeloStatus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="conteiner-pagina">
      <app-cabecalho-pagina titulo="Registrar Entrega de Cesta" />

      <div role="search" class="mb-3">
        <label for="busca-familia" class="rotulo text-lg">Buscar família por nome ou CPF parcial</label>
        <div class="relative">
          <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-700">
            <app-icone nome="busca" />
          </span>
          <input
            id="busca-familia"
            type="search"
            class="campo pl-11 text-lg"
            autocomplete="off"
            enterkeyhint="search"
            maxlength="60"
            aria-describedby="dica-busca total-resultados"
            [value]="termo()"
            (input)="termo.set($any($event.target).value)"
          />
        </div>
        <p id="dica-busca" class="dica">Ex.: "Maria José" ou "482.914" (dígitos do meio do CPF).</p>
      </div>

      <p id="total-resultados" class="mb-2 text-base font-semibold text-gray-800" aria-live="polite">
        {{ textoTotal() }}
      </p>

      <ul class="flex flex-col gap-3" aria-label="Famílias encontradas">
        @for (f of resultados(); track f.id) {
          <li>
            <button
              type="button"
              class="flex min-h-13 w-full flex-col items-start gap-1.5 rounded-2xl border-2 bg-white p-4 text-left shadow-sm hover:border-marca-700"
              [class.border-marca-700]="selecionada()?.id === f.id"
              [class.ring-4]="selecionada()?.id === f.id"
              [class.ring-marca-100]="selecionada()?.id === f.id"
              [class.border-gray-400]="selecionada()?.id !== f.id"
              [attr.aria-pressed]="selecionada()?.id === f.id"
              (click)="selecionar(f)"
            >
              <span class="text-lg font-bold">{{ f.nome_responsavel }}</span>
              <span class="text-base text-gray-800">CPF {{ f.documento_cpf }}</span>
              <span class="text-base text-gray-800">{{ f.bairro_referencia }} ({{ moradores(f) }})</span>
              @if (f.status !== 'ativo') {
                <app-selo-status tipo="neutro" icone="bloqueado" texto="Status: Inativa" />
              } @else if (atendidaNoMes(f.id)) {
                <!-- Validação com usuária: só "Última entrega" não deixava claro que a família já tinha recebido no mês. -->
                <app-selo-status
                  tipo="perigo"
                  icone="bloqueado"
                  [texto]="'Já recebeu a cesta de ' + mesUltimaEntrega(f.id) + ' (' + ultimaEntrega(f.id) + ')'"
                />
              } @else {
                <app-selo-status tipo="sucesso" texto="Status: Ativa" />
                @if (ultimaEntrega(f.id)) {
                  <span class="text-sm text-gray-700">Última entrega: {{ ultimaEntrega(f.id) }}</span>
                }
              }
            </button>
          </li>
        }
      </ul>

      <a [routerLink]="['/familias/nova']" [queryParams]="{ retorno: 'entrega' }" class="botao-secundario mt-4">
        <app-icone nome="mais" />
        Cadastrar Nova Família
      </a>

      @if (selecionada(); as f) {
        <section
          #resumo
          class="cartao mt-5 border-2 border-marca-700"
          aria-labelledby="titulo-resumo"
          tabindex="-1"
        >
          <h2 id="titulo-resumo" class="titulo-secao">Família selecionada</h2>
          <dl class="mt-2 flex flex-col gap-1 text-base">
            <div><dt class="inline font-semibold">Responsável: </dt><dd class="inline">{{ f.nome_responsavel }}</dd></div>
            <div><dt class="inline font-semibold">CPF: </dt><dd class="inline">{{ f.documento_cpf }}</dd></div>
            <div><dt class="inline font-semibold">Bairro: </dt><dd class="inline">{{ f.bairro_referencia }} ({{ moradores(f) }})</dd></div>
            @if (f.telefone_contato) {
              <div><dt class="inline font-semibold">Telefone: </dt><dd class="inline">{{ f.telefone_contato }}</dd></div>
            }
          </dl>
          @if (f.status !== 'ativo') {
            <p class="mt-3 flex gap-2 font-semibold text-perigo-texto">
              <app-icone nome="bloqueado" /> Cadastro inativo: a entrega será bloqueada.
            </p>
          } @else if (atendidaNoMes(f.id)) {
            <p
              id="aviso-bloqueio"
              class="mt-3 flex gap-2 rounded-xl border-2 border-perigo-borda bg-perigo-fundo p-3 font-semibold text-perigo-texto"
            >
              <app-icone nome="bloqueado" />
              <span class="min-w-0">
                Não entregue a cesta: esta família já recebeu a de {{ mesUltimaEntrega(f.id) }} em {{ ultimaEntrega(f.id) }}.
                Próxima retirada a partir de {{ proximaRetirada(f.id) }}.
              </span>
            </p>
          }

          <label for="observacao" class="rotulo mt-4">Observação (opcional)</label>
          <textarea
            id="observacao"
            class="campo min-h-20"
            rows="2"
            [attr.maxlength]="maxObservacao"
            aria-describedby="dica-observacao"
            [attr.aria-invalid]="observacaoInvalida() ? 'true' : null"
            [value]="observacao()"
            (input)="observacao.set($any($event.target).value)"
          ></textarea>
          <p id="dica-observacao" class="dica" [class.text-perigo-texto]="observacaoInvalida()">
            {{ observacaoInvalida() ? 'Não use os sinais < ou >.' : 'Ex.: retirada por familiar autorizado.' }}
          </p>

          <!-- Família bloqueada: o botão perde o destaque (o sistema ainda confirma o bloqueio na Tela 3). -->
          <button
            type="button"
            class="botao-grande mt-4"
            [class.botao-primario]="podeReceber(f)"
            [class.botao-secundario]="!podeReceber(f)"
            [attr.aria-describedby]="atendidaNoMes(f.id) ? 'aviso-bloqueio' : null"
            [disabled]="registrando() || observacaoInvalida()"
            (click)="confirmar(f)"
          >
            {{ registrando() ? 'Registrando…' : 'Confirmar Entrega de Cesta' }}
          </button>
        </section>
      }
    </div>
  `,
})
export class RegistrarEntregaPage {
  private readonly familias = inject(FamiliaService);
  private readonly entregas = inject(EntregaService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly resumo = viewChild<ElementRef<HTMLElement>>('resumo');

  protected readonly maxObservacao = MAXIMO_CARACTERES_OBSERVACAO;
  protected readonly termo = signal('');
  protected readonly observacao = signal('');
  protected readonly registrando = signal(false);
  private readonly idSelecionado = signal<string | null>(this.rota.snapshot.queryParamMap.get('familia'));

  private readonly todosResultados = computed(() => this.familias.buscar(this.termo()));
  protected readonly resultados = computed(() => this.todosResultados().slice(0, LIMITE_RESULTADOS));
  protected readonly selecionada = computed(
    () => this.familias.familias().find((f) => f.id === this.idSelecionado()) ?? null,
  );
  protected readonly observacaoInvalida = computed(() => contemHtml(this.observacao()));
  protected readonly textoTotal = computed(() => {
    const total = this.todosResultados().length;
    if (total === 0) return this.termo() ? 'Nenhuma família encontrada. Confira a grafia ou cadastre a família.' : 'Nenhuma família cadastrada ainda.';
    const texto = pluralizar(total, 'família encontrada', 'famílias encontradas');
    return total > LIMITE_RESULTADOS ? `${texto} — mostrando ${LIMITE_RESULTADOS}. Refine a busca.` : texto;
  });

  protected moradores(f: Familia): string {
    return pluralizar(f.qtd_moradores, 'morador', 'moradores');
  }

  protected atendidaNoMes(familiaId: string): boolean {
    return this.entregas.jaAtendidaNoMes(familiaId);
  }

  protected podeReceber(f: Familia): boolean {
    return f.status === 'ativo' && !this.atendidaNoMes(f.id);
  }

  protected mesUltimaEntrega(familiaId: string): string {
    const e = this.entregas.ultimaEntregaPorFamilia().get(familiaId);
    return e ? nomeMesAno(e.mes_referencia) : '';
  }

  protected proximaRetirada(familiaId: string): string {
    const e = this.entregas.ultimaEntregaPorFamilia().get(familiaId);
    return e ? nomeMesAno(proximoMesReferencia(e.mes_referencia)) : '';
  }

  protected ultimaEntrega(familiaId: string): string {
    const e = this.entregas.ultimaEntregaPorFamilia().get(familiaId);
    return e ? formatarDataBr(e.data_entrega) : '';
  }

  protected selecionar(f: Familia): void {
    this.idSelecionado.set(f.id);
    this.observacao.set('');
    // Leva o resumo + botão principal para a área visível (celular).
    setTimeout(() => this.resumo()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }

  protected async confirmar(f: Familia): Promise<void> {
    if (this.registrando()) return;
    this.registrando.set(true);
    try {
      await this.entregas.registrarEntrega(f.id, this.observacao());
      await this.router.navigateByUrl('/entregas/resultado');
    } finally {
      this.registrando.set(false);
    }
  }
}
