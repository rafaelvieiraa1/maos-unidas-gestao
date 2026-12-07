import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { mensagemAmigavel } from '../../core/errors/mensagens-erro';
import {
  CATEGORIAS_LOTE,
  ROTULO_CATEGORIA,
  ROTULO_UNIDADE,
  UNIDADES_MEDIDA,
  type CategoriaLote,
  type UnidadeMedida,
} from '../../core/models';
import { calcularStatusAlerta, diasParaVencer, rotuloValidade } from '../../core/services/estoque.regras';
import { EstoqueService, QUANTIDADE_MAXIMA_LOTE } from '../../core/services/estoque.service';
import { AvisosService } from '../../core/ui/avisos.service';
import { ehDataIsoValida, hojeIso } from '../../core/utils/datas';
import { CabecalhoPagina } from '../../shared/components/cabecalho-pagina';
import { ErroCampo, invalido } from '../../shared/components/erro-campo';
import { Icone } from '../../shared/components/icone';
import { SeloStatus, TIPO_POR_ALERTA } from '../../shared/components/selo-status';
import { Validadores } from '../../shared/validators/validadores';

const ROTULO_FAIXA = { vermelho: 'Vermelho (prioridade máxima)', amarelo: 'Amarelo (atenção)', verde: 'Verde (normal)' };

/** Cadastro de lote com validade obrigatória (RF03). */
@Component({
  selector: 'app-novo-lote-page',
  imports: [ReactiveFormsModule, CabecalhoPagina, ErroCampo, Icone, SeloStatus],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="conteiner-pagina">
      <app-cabecalho-pagina titulo="Cadastrar Novo Lote" voltarPara="/estoque" rotuloVoltar="Voltar para Estoque" />

      <form class="flex flex-col gap-5" [formGroup]="form" (ngSubmit)="salvar()" novalidate>
        <div>
          <label for="nome-item" class="rotulo">Nome do item *</label>
          <input
            id="nome-item"
            class="campo"
            formControlName="nome_item"
            autocomplete="off"
            maxlength="80"
            [attr.aria-invalid]="invalido(form.controls.nome_item, enviado())"
            aria-describedby="dica-nome-item erro-nome-item"
          />
          <p id="dica-nome-item" class="dica">Ex.: Feijão Carioca, Leite em Pó</p>
          <app-erro-campo [controle]="form.controls.nome_item" nome="o nome do item" id="erro-nome-item" [enviado]="enviado()" />
        </div>

        <div>
          <label for="categoria" class="rotulo">Categoria *</label>
          <select id="categoria" class="campo" formControlName="categoria">
            @for (c of categorias; track c) {
              <option [value]="c">{{ rotuloCategoria[c] }}</option>
            }
          </select>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label for="quantidade" class="rotulo">Quantidade *</label>
            <input
              id="quantidade"
              type="number"
              class="campo text-lg"
              formControlName="quantidade"
              inputmode="numeric"
              min="1"
              [attr.aria-invalid]="invalido(form.controls.quantidade, enviado())"
              aria-describedby="erro-quantidade"
            />
            <app-erro-campo [controle]="form.controls.quantidade" nome="a quantidade" id="erro-quantidade" [enviado]="enviado()" />
          </div>
          <div>
            <label for="unidade" class="rotulo">Unidade *</label>
            <select id="unidade" class="campo" formControlName="unidade_medida">
              @for (u of unidades; track u) {
                <option [value]="u">{{ rotuloUnidade[u] }}</option>
              }
            </select>
          </div>
        </div>

        <div>
          <label for="validade" class="rotulo">Data de validade *</label>
          <input
            id="validade"
            type="date"
            class="campo"
            formControlName="data_validade"
            [attr.min]="hoje"
            [attr.aria-invalid]="invalido(form.controls.data_validade, enviado())"
            aria-describedby="previa-validade erro-validade"
          />
          <app-erro-campo [controle]="form.controls.data_validade" nome="a data de validade" id="erro-validade" [enviado]="enviado()" />
          <div id="previa-validade" class="mt-2" aria-live="polite">
            @if (previa(); as p) {
              <app-selo-status [tipo]="p.tipo" [texto]="p.texto" />
            }
          </div>
        </div>

        <div>
          <label for="entrada" class="rotulo">Data de entrada *</label>
          <input
            id="entrada"
            type="date"
            class="campo"
            formControlName="data_entrada"
            [attr.max]="hoje"
            [attr.aria-invalid]="invalido(form.controls.data_entrada, enviado())"
            aria-describedby="erro-entrada"
          />
          <app-erro-campo [controle]="form.controls.data_entrada" nome="a data de entrada" id="erro-entrada" [enviado]="enviado()" />
        </div>

        @if (erro()) {
          <p class="flex gap-2 rounded-xl border-2 border-perigo-borda bg-perigo-fundo p-3 font-semibold text-perigo-texto" role="alert">
            <app-icone nome="bloqueado" />
            <span>{{ erro() }}</span>
          </p>
        }

        <button type="submit" class="botao-primario botao-grande" [disabled]="salvando()">
          {{ salvando() ? 'Salvando…' : 'Salvar Lote' }}
        </button>
      </form>
    </div>
  `,
})
export class NovoLotePage {
  private readonly estoque = inject(EstoqueService);
  private readonly avisos = inject(AvisosService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly hoje = hojeIso();
  protected readonly categorias = CATEGORIAS_LOTE;
  protected readonly unidades = UNIDADES_MEDIDA;
  protected readonly rotuloCategoria = ROTULO_CATEGORIA;
  protected readonly rotuloUnidade = ROTULO_UNIDADE;
  protected readonly invalido = invalido;
  protected readonly enviado = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');

  protected readonly form = this.fb.group({
    nome_item: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80), Validadores.semHtml]],
    categoria: ['graos' as CategoriaLote, [Validators.required]],
    quantidade: [1, [Validators.required, Validadores.inteiro(1, QUANTIDADE_MAXIMA_LOTE)]],
    unidade_medida: ['kg' as UnidadeMedida, [Validators.required]],
    data_validade: ['', [Validators.required, Validadores.data, Validadores.dataNaoPassada]],
    data_entrada: [this.hoje, [Validators.required, Validadores.data, Validadores.dataNaoFutura]],
  });

  private readonly validade = toSignal(this.form.controls.data_validade.valueChanges, { initialValue: '' });
  protected readonly previa = computed(() => {
    const v = this.validade();
    if (!ehDataIsoValida(v) || v < this.hoje) return null;
    const status = calcularStatusAlerta(v, this.hoje);
    return {
      tipo: TIPO_POR_ALERTA[status],
      texto: `${rotuloValidade(diasParaVencer(v, this.hoje))} — faixa ${ROTULO_FAIXA[status]}`,
    };
  });

  protected async salvar(): Promise<void> {
    this.enviado.set(true);
    this.erro.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    this.salvando.set(true);
    try {
      const v = this.form.getRawValue();
      const lote = await this.estoque.cadastrarLote({ ...v, quantidade: Number(v.quantidade) });
      this.avisos.sucesso(`Lote de ${lote.nome_item} cadastrado (salvo no aparelho).`);
      await this.router.navigateByUrl('/estoque');
    } catch (e) {
      this.erro.set(mensagemAmigavel(e));
    } finally {
      this.salvando.set(false);
    }
  }
}
