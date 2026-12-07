import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { caminhoInternoSeguro } from '../../core/auth/guards';
import { CREDENCIAIS_DEMONSTRACAO } from '../../core/data/seed/dados-demonstracao';
import { ConectividadeService } from '../../core/data/sync/conectividade.service';
import { mensagemAmigavel } from '../../core/errors/mensagens-erro';
import { ErroCampo, invalido } from '../../shared/components/erro-campo';
import { Icone } from '../../shared/components/icone';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, RouterLink, ErroCampo, Icone],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="conteiner-pagina flex min-h-dvh flex-col justify-center">
      <header class="mb-6 text-center">
        <span class="mx-auto mb-3 inline-flex size-16 items-center justify-center rounded-2xl bg-marca-700 text-white">
          <app-icone nome="cesta" tamanho="g" />
        </span>
        <h1 class="text-3xl" tabindex="-1">Mãos Unidas Gestão</h1>
        <p class="mt-1 text-base text-gray-700">Instituto Mãos Unidas do Bairro — Mangabeira, João Pessoa</p>
      </header>

      @if (reautenticar) {
        <p class="mb-4 rounded-2xl border-2 border-atencao-borda bg-atencao-fundo p-3 font-semibold text-atencao-texto" role="status">
          Sua sessão expirou. Entre novamente para enviar os registros salvos no aparelho — nada foi perdido.
        </p>
      }
      @if (!conectividade.online() && !auth.modoDemonstracao) {
        <p class="mb-4 flex gap-2 rounded-2xl border-2 border-atencao-borda bg-atencao-fundo p-3 font-semibold text-atencao-texto" role="status">
          <app-icone nome="sem-sinal" />
          <span>Sem internet. O primeiro acesso neste aparelho precisa de conexão.</span>
        </p>
      }

      <form class="cartao flex flex-col gap-4" [formGroup]="form" (ngSubmit)="entrar()" novalidate aria-labelledby="titulo-login">
        <h2 id="titulo-login" class="titulo-secao">Entrar</h2>

        <div>
          <label for="email" class="rotulo">E-mail</label>
          <input
            id="email"
            type="email"
            class="campo"
            formControlName="email"
            autocomplete="username"
            inputmode="email"
            autocapitalize="off"
            spellcheck="false"
            [attr.aria-invalid]="invalido(form.controls.email, enviado())"
            aria-describedby="erro-email"
          />
          <app-erro-campo [controle]="form.controls.email" nome="o e-mail" id="erro-email" [enviado]="enviado()" />
        </div>

        <div>
          <label for="senha" class="rotulo">Senha</label>
          <div class="flex gap-2">
            <input
              id="senha"
              class="campo"
              formControlName="senha"
              autocomplete="current-password"
              [type]="mostrarSenha() ? 'text' : 'password'"
              [attr.aria-invalid]="invalido(form.controls.senha, enviado())"
              aria-describedby="dica-senha erro-senha"
            />
            <button
              type="button"
              class="botao-compacto shrink-0"
              [attr.aria-pressed]="mostrarSenha()"
              (click)="mostrarSenha.set(!mostrarSenha())"
            >
              <app-icone [nome]="mostrarSenha() ? 'olho-fechado' : 'olho'" />
              <span class="sr-only">{{ mostrarSenha() ? 'Ocultar senha' : 'Mostrar senha' }}</span>
            </button>
          </div>
          <p id="dica-senha" class="dica">Mínimo de 8 caracteres, com letras e números.</p>
          <app-erro-campo [controle]="form.controls.senha" nome="a senha" id="erro-senha" [enviado]="enviado()" />
        </div>

        @if (erro()) {
          <p class="flex gap-2 rounded-xl border-2 border-perigo-borda bg-perigo-fundo p-3 font-semibold text-perigo-texto" role="alert">
            <app-icone nome="bloqueado" />
            <span>{{ erro() }}</span>
          </p>
        }

        <button type="submit" class="botao-primario botao-grande" [disabled]="carregando()">
          {{ carregando() ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>

      @if (auth.modoDemonstracao) {
        <section class="cartao mt-4 flex flex-col gap-3 border-info-borda bg-info-fundo" aria-labelledby="titulo-demo">
          <h2 id="titulo-demo" class="flex items-center gap-2 text-lg text-info-texto">
            <app-icone nome="info" /> Modo demonstração
          </h2>
          <p class="text-info-texto">
            A nuvem (Supabase) não está configurada. Os dados ficam só neste aparelho. Use uma conta fictícia:
          </p>
          <button type="button" class="botao-secundario" [disabled]="carregando()" (click)="entrarDemo('coordenadora')">
            Entrar como Ana Paula Silva (Coordenadora)
          </button>
          <button type="button" class="botao-secundario" [disabled]="carregando()" (click)="entrarDemo('voluntario')">
            Entrar como Carlos Eduardo (Voluntário)
          </button>
          <p class="text-sm text-info-texto">
            Senhas: {{ credenciais.coordenadora.senha }} (coordenadora) e {{ credenciais.voluntario.senha }} (voluntário).
          </p>
        </section>
      }

      <a routerLink="/sobre" class="link-voltar mx-auto mt-6 justify-center">
        <app-icone nome="info" tamanho="p" /> Conheça o projeto
      </a>
    </div>
  `,
})
export class LoginPage {
  protected readonly auth = inject(AuthService);
  protected readonly conectividade = inject(ConectividadeService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly credenciais = CREDENCIAIS_DEMONSTRACAO;
  protected readonly reautenticar = this.rota.snapshot.queryParamMap.get('reautenticar') === '1';
  protected readonly invalido = invalido;
  protected readonly carregando = signal(false);
  protected readonly enviado = signal(false);
  protected readonly erro = signal('');
  protected readonly mostrarSenha = signal(false);

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    senha: ['', [Validators.required, Validators.maxLength(72)]],
  });

  constructor() {
    const email = this.auth.usuario()?.email;
    if (email) this.form.controls.email.setValue(email);
  }

  protected entrarDemo(perfil: 'coordenadora' | 'voluntario'): void {
    this.form.setValue({ email: this.credenciais[perfil].email, senha: this.credenciais[perfil].senha });
    void this.entrar();
  }

  protected async entrar(): Promise<void> {
    this.enviado.set(true);
    this.erro.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    this.carregando.set(true);
    try {
      const { email, senha } = this.form.getRawValue();
      await this.auth.entrar(email, senha);
      const retorno = caminhoInternoSeguro(this.rota.snapshot.queryParamMap.get('retorno')) ?? '/';
      await this.router.navigateByUrl(retorno);
    } catch (e) {
      this.erro.set(mensagemAmigavel(e));
      this.form.controls.senha.reset('');
    } finally {
      this.carregando.set(false);
    }
  }
}
