import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { mensagemAmigavel } from '../../core/errors/mensagens-erro';
import { HORARIO_PERIODO, ROTULO_FUNCAO, ROTULO_PERFIL, ROTULO_PERIODO, type FuncaoAlocada, type Periodo } from '../../core/models';
import { MAXIMO_CONFIRMADOS, MINIMO_CONFIRMADOS } from '../../core/services/escala.regras';
import { EscalaService } from '../../core/services/escala.service';
import { AvisosService } from '../../core/ui/avisos.service';
import { hojeIso, proximoDiaDaSemana } from '../../core/utils/datas';
import { CabecalhoPagina } from '../../shared/components/cabecalho-pagina';
import { ErroCampo, invalido } from '../../shared/components/erro-campo';
import { Icone } from '../../shared/components/icone';
import { Validadores } from '../../shared/validators/validadores';

/** Criação de turnos — exclusivo da coordenação (RF04). */
@Component({
  selector: 'app-novo-turno-page',
  imports: [ReactiveFormsModule, CabecalhoPagina, ErroCampo, Icone],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="conteiner-pagina">
      <app-cabecalho-pagina titulo="Novo Turno" voltarPara="/escala" rotuloVoltar="Voltar para Escala" />

      <form class="flex flex-col gap-5" [formGroup]="form" (ngSubmit)="salvar()" novalidate>
        <div>
          <label for="data-turno" class="rotulo">Data do turno *</label>
          <input
            id="data-turno"
            type="date"
            class="campo"
            formControlName="data_turno"
            [attr.min]="hoje"
            [attr.aria-invalid]="invalido(form.controls.data_turno, enviado())"
            aria-describedby="erro-data-turno"
          />
          <app-erro-campo [controle]="form.controls.data_turno" nome="a data" id="erro-data-turno" [enviado]="enviado()" />
        </div>

        <fieldset>
          <legend class="rotulo">Período *</legend>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            @for (p of periodos; track p) {
              <label class="opcao-radio">
                <input type="radio" formControlName="periodo" [value]="p" />
                {{ rotuloPeriodo[p] }} ({{ horario[p] }})
              </label>
            }
          </div>
        </fieldset>

        <fieldset>
          <legend class="rotulo">Função *</legend>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            @for (f of funcoes; track f) {
              <label class="opcao-radio">
                <input type="radio" formControlName="funcao_alocada" [value]="f" />
                {{ rotuloFuncao[f] }}
              </label>
            }
          </div>
        </fieldset>

        <fieldset aria-describedby="dica-voluntarios">
          <legend class="rotulo">Voluntários *</legend>
          <p id="dica-voluntarios" class="dica mb-2">
            Selecione quem vai trabalhar. A equipe ideal é de {{ minimo }} a {{ maximo }} pessoas por função. Cada pessoa fica com
            presença "Pendente" até confirmar.
          </p>
          <div class="flex flex-col gap-2">
            @for (v of voluntarios(); track v.id) {
              <label class="opcao-radio">
                <input type="checkbox" [checked]="selecionados().has(v.id)" (change)="alternar(v.id)" />
                <span>{{ v.nome_completo }} <span class="text-gray-700">({{ rotuloPerfil[v.perfil_acesso] }})</span></span>
              </label>
            } @empty {
              <p class="text-gray-700">Nenhum voluntário cadastrado.</p>
            }
          </div>
          <p class="mt-2 font-semibold" aria-live="polite">{{ selecionados().size }} selecionado(s)</p>
        </fieldset>

        @if (erro()) {
          <p class="flex gap-2 rounded-xl border-2 border-perigo-borda bg-perigo-fundo p-3 font-semibold text-perigo-texto" role="alert">
            <app-icone nome="bloqueado" />
            <span>{{ erro() }}</span>
          </p>
        }

        <button type="submit" class="botao-primario botao-grande" [disabled]="salvando()">
          {{ salvando() ? 'Salvando…' : 'Salvar Turno' }}
        </button>
      </form>
    </div>
  `,
})
export class NovoTurnoPage {
  private readonly escala = inject(EscalaService);
  private readonly avisos = inject(AvisosService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly hoje = hojeIso();
  protected readonly periodos: Periodo[] = ['manha', 'tarde'];
  protected readonly funcoes: FuncaoAlocada[] = ['entrega_cestas', 'triagem_estoque'];
  protected readonly rotuloPeriodo = ROTULO_PERIODO;
  protected readonly rotuloFuncao = ROTULO_FUNCAO;
  protected readonly rotuloPerfil = ROTULO_PERFIL;
  protected readonly horario = HORARIO_PERIODO;
  protected readonly minimo = MINIMO_CONFIRMADOS;
  protected readonly maximo = MAXIMO_CONFIRMADOS;
  protected readonly voluntarios = this.escala.voluntariosAtivos;
  protected readonly invalido = invalido;
  protected readonly enviado = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');
  protected readonly selecionados = signal(new Set<string>());

  protected readonly form = this.fb.group({
    data_turno: [proximoDiaDaSemana(6), [Validators.required, Validadores.data, Validadores.dataNaoPassada]],
    periodo: ['manha' as Periodo, [Validators.required]],
    funcao_alocada: ['entrega_cestas' as FuncaoAlocada, [Validators.required]],
  });

  protected alternar(id: string): void {
    this.selecionados.update((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  protected async salvar(): Promise<void> {
    this.enviado.set(true);
    this.erro.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.selecionados().size === 0) {
      this.erro.set('Selecione pelo menos um voluntário.');
      return;
    }
    this.salvando.set(true);
    try {
      const r = await this.escala.criarTurnos({ ...this.form.getRawValue(), voluntario_ids: [...this.selecionados()] });
      let mensagem = `${r.criados} voluntário(s) escalado(s).`;
      if (r.jaEscalados.length) mensagem += ` Já estavam escalados neste período: ${r.jaEscalados.join(', ')}.`;
      this.avisos.sucesso(mensagem);
      if (r.situacao === 'excesso') this.avisos.atencao('Atenção: este turno já passou do limite ideal de confirmados.');
      await this.router.navigateByUrl('/escala');
    } catch (e) {
      this.erro.set(mensagemAmigavel(e));
    } finally {
      this.salvando.set(false);
    }
  }
}
