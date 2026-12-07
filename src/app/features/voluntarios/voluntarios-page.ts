import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { mensagemAmigavel } from '../../core/errors/mensagens-erro';
import { ROTULO_PERFIL, type PerfilAcesso } from '../../core/models';
import { EscalaService } from '../../core/services/escala.service';
import { VoluntarioService } from '../../core/services/voluntario.service';
import { AvisosService } from '../../core/ui/avisos.service';
import { CabecalhoPagina } from '../../shared/components/cabecalho-pagina';
import { ErroCampo, invalido } from '../../shared/components/erro-campo';
import { Icone } from '../../shared/components/icone';
import { SeloStatus } from '../../shared/components/selo-status';
import { Validadores } from '../../shared/validators/validadores';

/** Voluntários — a coordenação cadastra contas de acesso (via Edge Function segura). */
@Component({
  selector: 'app-voluntarios-page',
  imports: [ReactiveFormsModule, CabecalhoPagina, ErroCampo, Icone, SeloStatus],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="conteiner-pagina flex flex-col gap-6">
      <app-cabecalho-pagina titulo="Voluntários" />

      <section aria-labelledby="titulo-lista">
        <h2 id="titulo-lista" class="mb-3 titulo-secao">Equipe ({{ voluntarios().length }})</h2>
        <ul class="flex flex-col gap-2">
          @for (v of voluntarios(); track v.id) {
            <li class="cartao flex flex-wrap items-center justify-between gap-2">
              <span class="font-semibold">{{ v.nome_completo }}</span>
              <app-selo-status
                [tipo]="v.perfil_acesso === 'coordenadora' ? 'info' : 'neutro'"
                [icone]="v.perfil_acesso === 'coordenadora' ? 'cadeado' : 'pessoas'"
                [texto]="rotuloPerfil[v.perfil_acesso]"
              />
            </li>
          }
        </ul>
      </section>

      <section class="cartao" aria-labelledby="titulo-novo">
        <h2 id="titulo-novo" class="titulo-secao">Cadastrar voluntário</h2>
        @if (!criaConta) {
          <p class="mt-2 rounded-xl border-2 border-info-borda bg-info-fundo p-3 text-info-texto">
            Modo demonstração: o voluntário entra na escala deste aparelho, mas não recebe login. Com o Supabase configurado, a
            conta de acesso é criada na nuvem.
          </p>
        }
        <form class="mt-4 flex flex-col gap-4" [formGroup]="form" (ngSubmit)="salvar()" novalidate>
          <div>
            <label for="nome-vol" class="rotulo">Nome completo *</label>
            <input
              id="nome-vol"
              class="campo"
              formControlName="nome_completo"
              autocomplete="off"
              maxlength="120"
              [attr.aria-invalid]="invalido(form.controls.nome_completo, enviado())"
              aria-describedby="erro-nome-vol"
            />
            <app-erro-campo [controle]="form.controls.nome_completo" nome="o nome" id="erro-nome-vol" [enviado]="enviado()" />
          </div>
          @if (criaConta) {
            <div>
              <label for="email-vol" class="rotulo">E-mail de acesso *</label>
              <input
                id="email-vol"
                type="email"
                class="campo"
                formControlName="email"
                autocomplete="off"
                inputmode="email"
                autocapitalize="off"
                [attr.aria-invalid]="invalido(form.controls.email, enviado())"
                aria-describedby="erro-email-vol"
              />
              <app-erro-campo [controle]="form.controls.email" nome="o e-mail" id="erro-email-vol" [enviado]="enviado()" />
            </div>
            <div>
              <label for="senha-vol" class="rotulo">Senha provisória *</label>
              <input
                id="senha-vol"
                type="text"
                class="campo"
                formControlName="senha_provisoria"
                autocomplete="new-password"
                [attr.aria-invalid]="invalido(form.controls.senha_provisoria, enviado())"
                aria-describedby="dica-senha-vol erro-senha-vol"
              />
              <p id="dica-senha-vol" class="dica">8 ou mais caracteres, com letras e números. Entregue pessoalmente.</p>
              <app-erro-campo [controle]="form.controls.senha_provisoria" nome="a senha" id="erro-senha-vol" [enviado]="enviado()" />
            </div>
          }
          <fieldset>
            <legend class="rotulo">Perfil de acesso *</legend>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label class="opcao-radio">
                <input type="radio" formControlName="perfil_acesso" value="voluntario" />
                Voluntário
              </label>
              <label class="opcao-radio">
                <input type="radio" formControlName="perfil_acesso" value="coordenadora" />
                Coordenadora
              </label>
            </div>
          </fieldset>
          @if (erro()) {
            <p class="flex gap-2 rounded-xl border-2 border-perigo-borda bg-perigo-fundo p-3 font-semibold text-perigo-texto" role="alert">
              <app-icone nome="bloqueado" />
              <span>{{ erro() }}</span>
            </p>
          }
          <button type="submit" class="botao-primario" [disabled]="salvando()">
            {{ salvando() ? 'Salvando…' : 'Cadastrar voluntário' }}
          </button>
        </form>
      </section>
    </div>
  `,
})
export class VoluntariosPage {
  private readonly servico = inject(VoluntarioService);
  private readonly avisos = inject(AvisosService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly voluntarios = inject(EscalaService).voluntarios;
  protected readonly criaConta = this.servico.criaContaDeAcesso;
  protected readonly rotuloPerfil = ROTULO_PERFIL;
  protected readonly invalido = invalido;
  protected readonly enviado = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');

  protected readonly form = this.fb.group({
    nome_completo: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120), Validadores.semHtml]],
    email: ['', this.criaConta ? [Validators.required, Validators.email] : []],
    senha_provisoria: ['', this.criaConta ? [Validators.required, Validadores.senhaForte] : []],
    perfil_acesso: ['voluntario' as PerfilAcesso, [Validators.required]],
  });

  protected async salvar(): Promise<void> {
    this.enviado.set(true);
    this.erro.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.salvando.set(true);
    try {
      const v = await this.servico.cadastrar(this.form.getRawValue());
      this.avisos.sucesso(`${v.nome_completo} cadastrado(a).`);
      this.form.reset({ nome_completo: '', email: '', senha_provisoria: '', perfil_acesso: 'voluntario' });
      this.enviado.set(false);
    } catch (e) {
      this.erro.set(mensagemAmigavel(e));
    } finally {
      this.salvando.set(false);
    }
  }
}
