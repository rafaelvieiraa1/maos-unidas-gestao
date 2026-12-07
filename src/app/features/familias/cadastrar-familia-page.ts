import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { mensagemAmigavel } from '../../core/errors/mensagens-erro';
import { BAIRROS_SUGERIDOS, MAXIMO_MORADORES, TAMANHO_BAIRRO, TAMANHO_NOME } from '../../core/services/familia.regras';
import { FamiliaService } from '../../core/services/familia.service';
import { AvisosService } from '../../core/ui/avisos.service';
import { formatarCpfDigitando } from '../../core/utils/cpf';
import { formatarTelefone } from '../../core/utils/texto';
import { CabecalhoPagina } from '../../shared/components/cabecalho-pagina';
import { ErroCampo, invalido } from '../../shared/components/erro-campo';
import { Icone } from '../../shared/components/icone';
import { Validadores } from '../../shared/validators/validadores';

/** Cadastro único de família (RF01) — dados mínimos, sem endereço completo nem renda. */
@Component({
  selector: 'app-cadastrar-familia-page',
  imports: [ReactiveFormsModule, CabecalhoPagina, ErroCampo, Icone],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="conteiner-pagina">
      <app-cabecalho-pagina
        titulo="Cadastrar Nova Família"
        [voltarPara]="voltarPara"
        [rotuloVoltar]="paraEntrega ? 'Voltar para Registrar Entrega' : 'Voltar para Famílias'"
      />

      <form class="flex flex-col gap-5" [formGroup]="form" (ngSubmit)="salvar()" novalidate>
        <p class="rounded-2xl border-2 border-info-borda bg-info-fundo p-3 text-info-texto">
          <strong>Privacidade:</strong> o CPF completo não é guardado — só os dígitos do meio (ex.: ***.482.914-**) e um código
          protegido para evitar cadastro em dobro. Não informe endereço completo, renda ou dados de saúde.
        </p>

        <div>
          <label for="nome" class="rotulo">Nome do responsável *</label>
          <input
            id="nome"
            class="campo"
            formControlName="nome_responsavel"
            autocomplete="off"
            autocapitalize="words"
            [attr.maxlength]="tamanhoNome.maximo"
            [attr.aria-invalid]="invalido(form.controls.nome_responsavel, enviado())"
            aria-describedby="erro-nome"
          />
          <app-erro-campo [controle]="form.controls.nome_responsavel" nome="o nome do responsável" id="erro-nome" [enviado]="enviado()" />
        </div>

        <div>
          <label for="cpf" class="rotulo">CPF do responsável *</label>
          <input
            id="cpf"
            class="campo"
            formControlName="cpf"
            inputmode="numeric"
            autocomplete="off"
            maxlength="14"
            [attr.aria-invalid]="invalido(form.controls.cpf, enviado())"
            aria-describedby="dica-cpf erro-cpf"
            (input)="mascararCpf($event)"
          />
          <p id="dica-cpf" class="dica">Somente números. Ex.: 123.482.914-07</p>
          <app-erro-campo [controle]="form.controls.cpf" nome="o CPF" id="erro-cpf" [enviado]="enviado()" />
        </div>

        <div>
          <label for="telefone" class="rotulo">Telefone para contato (opcional)</label>
          <input
            id="telefone"
            type="tel"
            class="campo"
            formControlName="telefone_contato"
            inputmode="tel"
            autocomplete="off"
            maxlength="15"
            [attr.aria-invalid]="invalido(form.controls.telefone_contato, enviado())"
            aria-describedby="erro-telefone"
            (input)="mascararTelefone($event)"
          />
          <app-erro-campo [controle]="form.controls.telefone_contato" nome="o telefone" id="erro-telefone" [enviado]="enviado()" />
        </div>

        <div>
          <label for="bairro" class="rotulo">Bairro de referência *</label>
          <input
            id="bairro"
            class="campo"
            formControlName="bairro_referencia"
            list="lista-bairros"
            autocomplete="off"
            [attr.maxlength]="tamanhoBairro.maximo"
            [attr.aria-invalid]="invalido(form.controls.bairro_referencia, enviado())"
            aria-describedby="dica-bairro erro-bairro"
          />
          <datalist id="lista-bairros">
            @for (b of bairros; track b) {
              <option [value]="b"></option>
            }
          </datalist>
          <p id="dica-bairro" class="dica">Apenas o bairro (sem rua e número). Ex.: Mangabeira IV</p>
          <app-erro-campo [controle]="form.controls.bairro_referencia" nome="o bairro" id="erro-bairro" [enviado]="enviado()" />
        </div>

        <div>
          <label for="moradores" class="rotulo">Quantidade de moradores *</label>
          <div class="flex items-stretch gap-2">
            <button type="button" class="botao-compacto min-w-14" (click)="ajustarMoradores(-1)" aria-label="Diminuir moradores">
              <app-icone nome="menos" />
            </button>
            <input
              id="moradores"
              type="number"
              class="campo text-center text-lg font-bold"
              formControlName="qtd_moradores"
              inputmode="numeric"
              min="1"
              [attr.max]="maxMoradores"
              [attr.aria-invalid]="invalido(form.controls.qtd_moradores, enviado())"
              aria-describedby="erro-moradores"
            />
            <button type="button" class="botao-compacto min-w-14" (click)="ajustarMoradores(1)" aria-label="Aumentar moradores">
              <app-icone nome="mais" />
            </button>
          </div>
          <app-erro-campo [controle]="form.controls.qtd_moradores" nome="a quantidade de moradores" id="erro-moradores" [enviado]="enviado()" />
        </div>

        @if (erro()) {
          <p class="flex gap-2 rounded-xl border-2 border-perigo-borda bg-perigo-fundo p-3 font-semibold text-perigo-texto" role="alert">
            <app-icone nome="bloqueado" />
            <span>{{ erro() }}</span>
          </p>
        }

        <button type="submit" class="botao-primario botao-grande" [disabled]="salvando()">
          {{ salvando() ? 'Salvando…' : 'Salvar Família' }}
        </button>
      </form>
    </div>
  `,
})
export class CadastrarFamiliaPage {
  private readonly familias = inject(FamiliaService);
  private readonly avisos = inject(AvisosService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly paraEntrega = inject(ActivatedRoute).snapshot.queryParamMap.get('retorno') === 'entrega';
  protected readonly voltarPara = this.paraEntrega ? '/entregas/nova' : '/familias';
  protected readonly bairros = BAIRROS_SUGERIDOS;
  protected readonly maxMoradores = MAXIMO_MORADORES;
  protected readonly tamanhoNome = TAMANHO_NOME;
  protected readonly tamanhoBairro = TAMANHO_BAIRRO;
  protected readonly invalido = invalido;
  protected readonly enviado = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');

  protected readonly form = this.fb.group({
    nome_responsavel: [
      '',
      [Validators.required, Validators.minLength(TAMANHO_NOME.minimo), Validators.maxLength(TAMANHO_NOME.maximo), Validadores.semHtml],
    ],
    cpf: ['', [Validators.required, Validadores.cpf]],
    telefone_contato: ['', [Validadores.telefone]],
    bairro_referencia: [
      '',
      [Validators.required, Validators.minLength(TAMANHO_BAIRRO.minimo), Validators.maxLength(TAMANHO_BAIRRO.maximo), Validadores.semHtml],
    ],
    qtd_moradores: [1, [Validators.required, Validadores.inteiro(1, MAXIMO_MORADORES)]],
  });

  protected mascararCpf(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.form.controls.cpf.setValue(formatarCpfDigitando(valor));
  }

  protected mascararTelefone(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.form.controls.telefone_contato.setValue(formatarTelefone(valor));
  }

  protected ajustarMoradores(delta: number): void {
    const c = this.form.controls.qtd_moradores;
    const atual = Number(c.value) || 0;
    c.setValue(Math.min(MAXIMO_MORADORES, Math.max(1, atual + delta)));
    c.markAsTouched();
  }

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
      const familia = await this.familias.cadastrar({ ...v, qtd_moradores: Number(v.qtd_moradores) });
      this.avisos.sucesso(`Família de ${familia.nome_responsavel} cadastrada (salvo no aparelho).`);
      if (this.paraEntrega) {
        await this.router.navigate(['/entregas/nova'], { queryParams: { familia: familia.id } });
      } else {
        await this.router.navigateByUrl('/familias');
      }
    } catch (e) {
      this.erro.set(mensagemAmigavel(e));
    } finally {
      this.salvando.set(false);
    }
  }
}
