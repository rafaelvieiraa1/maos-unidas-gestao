import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Icone, type NomeIcone } from '../../shared/components/icone';
import { SeloStatus, type TipoSelo } from '../../shared/components/selo-status';

interface Contraste {
  icone: NomeIcone;
  titulo: string;
  antes: string;
  agora: string;
}

interface Passo {
  numero: number;
  titulo: string;
  texto: string;
  imagem: string;
  alt: string;
}

interface Numero {
  valor: string;
  rotulo: string;
}

interface Selo {
  tipo: TipoSelo;
  texto: string;
  icone?: NomeIcone;
}

/** Endereço público do código-fonte (repositório oficial do projeto). */
export const URL_REPOSITORIO = 'https://github.com/rafaelvieiraa1/maos-unidas-gestao';

/**
 * Página pública de apresentação do projeto (/sobre).
 * Não exige login: serve para divulgar o MVP à comunidade, à banca e a novos voluntários.
 * Imagens em /sobre/*.webp ficam num grupo "lazy" do service worker — o celular do
 * voluntário não baixa nada desta página se nunca abri-la.
 */
@Component({
  selector: 'app-sobre-page',
  imports: [RouterLink, Icone, SeloStatus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .vidro {
      background: rgb(255 255 255 / 0.96);
      box-shadow:
        0 18px 40px -12px rgb(15 23 42 / 0.45),
        0 0 0 1px rgb(15 23 42 / 0.06);
    }
    .flutuar {
      animation: flutuar 6s ease-in-out infinite;
    }
    .flutuar-lento {
      animation: flutuar 7.5s ease-in-out -2s infinite;
    }
    @keyframes flutuar {
      0%,
      100% {
        transform: translateY(0);
      }
      50% {
        transform: translateY(-8px);
      }
    }
    .brilho {
      background:
        radial-gradient(60% 50% at 85% 20%, rgb(251 191 36 / 0.28), transparent 70%),
        radial-gradient(50% 45% at 10% 90%, rgb(59 130 246 / 0.35), transparent 70%),
        linear-gradient(160deg, #1e3a8a 0%, #172554 55%, #0f172a 100%);
    }
    .pontilhado {
      background-image: radial-gradient(rgb(255 255 255 / 0.09) 1px, transparent 1px);
      background-size: 22px 22px;
    }
  `,
  template: `
    <div class="overflow-x-clip">
      <!-- ================= TOPO + HERÓI ================= -->
      <div class="brilho relative text-white">
        <div class="pontilhado pointer-events-none absolute inset-0" aria-hidden="true"></div>

        <nav
          class="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6"
          aria-label="Apresentação"
        >
          <span class="flex min-w-0 items-center gap-2.5 text-lg font-bold">
            <span
              class="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-gray-950"
            >
              <app-icone nome="cesta" />
            </span>
            <span class="min-w-0">Mãos Unidas Gestão</span>
          </span>
          <a
            routerLink="/login"
            class="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-white/70 px-4 font-semibold hover:bg-white/10"
          >
            {{ rotuloEntrar() }}
          </a>
        </nav>

        <header
          class="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-6 pb-20 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:pt-12 lg:pb-28"
        >
          <div class="min-w-0">
            <p
              class="mb-5 inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-amber-300/50 bg-amber-300/10 px-3 py-1 text-sm font-semibold text-amber-200"
            >
              <span class="size-2 shrink-0 rounded-full bg-amber-300" aria-hidden="true"></span>
              Mangabeira, João Pessoa · ODS 2 Fome Zero
            </p>
            <h1
              tabindex="-1"
              class="text-4xl leading-[1.05] font-extrabold tracking-tight text-balance text-white sm:text-5xl lg:text-6xl"
            >
              A cesta certa, para a família certa, <span class="text-amber-300">todo mês.</span>
            </h1>
            <p class="mt-6 max-w-xl text-lg text-blue-100 sm:text-xl">
              Aplicativo de celular que organiza a entrega de cestas básicas, o estoque de alimentos
              doados e a escala de voluntários do Instituto Mãos Unidas do Bairro.
              <strong class="text-white">Funciona mesmo sem internet.</strong>
            </p>
            <div class="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                routerLink="/login"
                class="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 text-lg font-bold text-gray-950 shadow-lg shadow-amber-500/20 hover:bg-amber-300"
              >
                {{ rotuloAcao() }}
                <app-icone nome="seta-direita" />
              </a>
              <a
                [href]="repositorio"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 border-white/60 px-6 text-lg font-semibold hover:bg-white/10"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  fill="currentColor"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.4-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"
                  />
                </svg>
                Ver o código
                <span class="sr-only">(abre o GitHub em nova aba)</span>
              </a>
            </div>
            <ul class="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-base text-blue-100">
              @for (item of destaquesHeroi; track item) {
                <li class="flex items-center gap-2">
                  <app-icone nome="ok" tamanho="p" class="text-amber-300" />
                  {{ item }}
                </li>
              }
            </ul>
          </div>

          <!-- Celular com a Tela 1 real + selos flutuantes (decorativos: o conteúdo já está na imagem). -->
          <div class="relative mx-auto w-full max-w-[18rem] sm:max-w-[19rem]">
            <div
              class="rounded-[2.6rem] bg-gray-950 p-2.5 shadow-2xl shadow-black/50 ring-1 ring-white/15"
            >
              <img
                src="sobre/tela-inicio.webp"
                width="540"
                height="1169"
                fetchpriority="high"
                class="block h-auto w-full rounded-[2rem]"
                alt="Tela inicial do aplicativo no celular: saudação à coordenadora, aviso de modo offline com 2 registros aguardando sincronização, próximo turno com botão Confirmar Minha Presença e atalhos para Registrar Entrega de Cesta, Estoque e Escala."
              />
            </div>
            <div
              aria-hidden="true"
              class="vidro flutuar absolute top-[22%] -left-6 hidden max-w-[15rem] rounded-2xl p-3 sm:block lg:-left-24"
            >
              <app-selo-status tipo="perigo" icone="bloqueado" texto="Entrega bloqueada" />
              <p class="mt-1.5 text-sm font-medium text-gray-800">
                Severina já recebeu em Dezembro/2026
              </p>
            </div>
            <div
              aria-hidden="true"
              class="vidro flutuar-lento absolute bottom-[14%] -right-4 hidden max-w-[14rem] rounded-2xl p-3 sm:block lg:-right-16"
            >
              <app-selo-status tipo="perigo" texto="Vence em 4 dias" />
              <p class="mt-1.5 text-sm font-medium text-gray-800">Leite em Pó · retire primeiro</p>
            </div>
          </div>
        </header>
      </div>

      <!-- ================= PROBLEMA → SOLUÇÃO ================= -->
      <section class="bg-white py-20 sm:py-24" aria-labelledby="titulo-antes-agora">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <p class="text-sm font-bold tracking-widest text-marca-700 uppercase">O problema</p>
          <h2
            id="titulo-antes-agora"
            class="mt-2 max-w-3xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
          >
            Papel, caderno e WhatsApp não davam conta de 120 famílias.
          </h2>
          <p class="mt-4 max-w-2xl text-lg text-gray-700">
            No mutirão mensal, a equipe trabalha em pé, com pressa e num galpão onde o sinal de
            internet some. Cada ferramenta improvisada virava um problema:
          </p>

          <ul class="mt-12 grid gap-5 md:grid-cols-2">
            @for (item of contrastes; track item.titulo) {
              <li
                class="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-gray-200 bg-slate-50"
              >
                <div class="flex items-center gap-3 px-6 pt-6">
                  <span
                    class="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-marca-700 text-white"
                  >
                    <app-icone [nome]="item.icone" />
                  </span>
                  <h3 class="min-w-0 text-xl font-bold">{{ item.titulo }}</h3>
                </div>
                <div class="grid flex-1 gap-3 p-6 sm:grid-cols-2">
                  <div class="min-w-0 rounded-2xl border-l-4 border-perigo-borda bg-white p-4">
                    <p
                      class="flex items-center gap-1.5 text-sm font-bold tracking-wide text-perigo-texto uppercase"
                    >
                      <app-icone nome="fechar" tamanho="p" /> Antes
                    </p>
                    <p class="mt-1.5 text-gray-800">{{ item.antes }}</p>
                  </div>
                  <div class="min-w-0 rounded-2xl border-l-4 border-sucesso-borda bg-white p-4">
                    <p
                      class="flex items-center gap-1.5 text-sm font-bold tracking-wide text-sucesso-texto uppercase"
                    >
                      <app-icone nome="ok" tamanho="p" /> Agora
                    </p>
                    <p class="mt-1.5 text-gray-800">{{ item.agora }}</p>
                  </div>
                </div>
              </li>
            }
          </ul>
        </div>
      </section>

      <!-- ================= COMO FUNCIONA ================= -->
      <section class="bg-slate-50 py-20 sm:py-24" aria-labelledby="titulo-como-funciona">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <p class="text-sm font-bold tracking-widest text-marca-700 uppercase">Como funciona</p>
          <h2
            id="titulo-como-funciona"
            class="mt-2 max-w-3xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
          >
            Uma entrega em três toques — com ou sem sinal.
          </h2>

          <ol class="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            @for (passo of passos; track passo.numero) {
              <li class="flex min-w-0 flex-col">
                <div class="flex items-start gap-3">
                  <span
                    class="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-400 text-lg font-extrabold text-gray-950"
                    aria-hidden="true"
                    >{{ passo.numero }}</span
                  >
                  <div class="min-w-0">
                    <h3 class="text-xl font-bold">
                      <span class="sr-only">Passo {{ passo.numero }}: </span>{{ passo.titulo }}
                    </h3>
                    <p class="mt-1 text-gray-700">{{ passo.texto }}</p>
                  </div>
                </div>

                @if (passo.numero === 3) {
                  <div
                    class="mt-4 inline-flex self-start rounded-xl border-2 border-gray-300 bg-white p-1"
                    role="group"
                    aria-label="Resultado mostrado"
                  >
                    <button
                      type="button"
                      class="min-h-11 rounded-lg px-4 font-semibold"
                      [class]="
                        resultado() === 'aprovada'
                          ? 'bg-sucesso-borda text-white'
                          : 'text-gray-800 hover:bg-gray-100'
                      "
                      [attr.aria-pressed]="resultado() === 'aprovada'"
                      (click)="resultado.set('aprovada')"
                    >
                      Aprovada
                    </button>
                    <button
                      type="button"
                      class="min-h-11 rounded-lg px-4 font-semibold"
                      [class]="
                        resultado() === 'bloqueada'
                          ? 'bg-perigo-borda text-white'
                          : 'text-gray-800 hover:bg-gray-100'
                      "
                      [attr.aria-pressed]="resultado() === 'bloqueada'"
                      (click)="resultado.set('bloqueada')"
                    >
                      Bloqueada
                    </button>
                  </div>
                }

                <div class="h-5 shrink-0" aria-hidden="true"></div>
                <div
                  class="mx-auto mt-auto w-full max-w-[17rem] rounded-[2.4rem] bg-gray-950 p-2 shadow-xl shadow-slate-900/25"
                >
                  @if (passo.numero === 3) {
                    <!-- As duas telas ficam carregadas e sobrepostas: a troca é instantânea (sem tela preta). -->
                    <div class="grid">
                      @for (img of imagensResultado; track img.chave) {
                        <img
                          [src]="img.src"
                          width="540"
                          height="1169"
                          loading="lazy"
                          decoding="async"
                          class="col-start-1 row-start-1 block h-auto w-full rounded-[1.9rem] transition-opacity duration-300"
                          [class.opacity-0]="resultado() !== img.chave"
                          [attr.aria-hidden]="resultado() !== img.chave ? 'true' : null"
                          [alt]="img.alt"
                        />
                      }
                    </div>
                  } @else {
                    <img
                      [src]="passo.imagem"
                      width="540"
                      height="1169"
                      loading="lazy"
                      decoding="async"
                      class="block h-auto w-full rounded-[1.9rem]"
                      [alt]="passo.alt"
                    />
                  }
                </div>
              </li>
            }
          </ol>
        </div>
      </section>

      <!-- ================= ACESSIBILIDADE ================= -->
      <section class="bg-white py-20 sm:py-24" aria-labelledby="titulo-acessibilidade">
        <div class="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <div class="min-w-0">
            <p class="text-sm font-bold tracking-widest text-marca-700 uppercase">Acessibilidade</p>
            <h2
              id="titulo-acessibilidade"
              class="mt-2 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
            >
              Nada depende só da cor.
            </h2>
            <p class="mt-4 text-lg text-gray-700">
              Sol forte no galpão, tela trincada, daltonismo, pouca familiaridade com o celular:
              cada aviso combina
              <strong>texto explícito</strong>, <strong>ícone com forma própria</strong> e
              <strong>cor</strong>. Tire a cor e a mensagem continua lá.
            </p>
            <ul class="mt-6 grid gap-3 text-gray-800 sm:grid-cols-2">
              @for (item of recursosAcessibilidade; track item) {
                <li class="flex gap-2">
                  <app-icone nome="ok" tamanho="p" class="mt-1 text-sucesso-borda" />
                  <span class="min-w-0">{{ item }}</span>
                </li>
              }
            </ul>
          </div>

          <div class="min-w-0 rounded-3xl border border-gray-200 bg-slate-50 p-6 sm:p-8">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h3 class="text-lg font-bold">Alertas do estoque e da entrega</h3>
              <button
                type="button"
                class="botao-compacto"
                [attr.aria-pressed]="tonsDeCinza()"
                (click)="tonsDeCinza.set(!tonsDeCinza())"
              >
                <app-icone nome="olho" tamanho="p" />
                {{ tonsDeCinza() ? 'Ver com cores' : 'Ver em tons de cinza' }}
              </button>
            </div>
            <ul
              class="mt-6 flex flex-col gap-3 transition-[filter] duration-500"
              [class.grayscale]="tonsDeCinza()"
            >
              @for (selo of selosDemonstracao; track selo.texto) {
                <li
                  class="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-gray-200"
                >
                  <app-selo-status
                    [tipo]="selo.tipo"
                    [texto]="selo.texto"
                    [icone]="selo.icone ?? null"
                  />
                </li>
              }
            </ul>
            <p class="mt-4 text-sm text-gray-700" aria-live="polite">
              {{
                tonsDeCinza()
                  ? 'Mesmo sem cor: octógono = crítico, triângulo = atenção, círculo com ✓ = tudo certo, círculo com ✕ = bloqueado.'
                  : 'Toque em “Ver em tons de cinza” para simular quem não distingue as cores.'
              }}
            </p>
          </div>
        </div>
      </section>

      <!-- ================= NÚMEROS ================= -->
      <section class="brilho py-20 text-white sm:py-24" aria-labelledby="titulo-numeros">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <p class="text-sm font-bold tracking-widest text-amber-300 uppercase">Qualidade medida</p>
          <h2
            id="titulo-numeros"
            class="mt-2 max-w-3xl text-3xl font-extrabold tracking-tight text-balance text-white sm:text-4xl"
          >
            Rápido no 4G fraco, firme sem sinal.
          </h2>
          <dl class="mt-12 grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
            @for (n of numeros; track n.rotulo) {
              <div
                class="flex min-w-0 flex-col-reverse rounded-3xl border border-white/15 bg-white/5 p-6"
              >
                <dt class="mt-2 text-base text-blue-100">{{ n.rotulo }}</dt>
                <dd class="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                  {{ n.valor }}
                </dd>
              </div>
            }
          </dl>
        </div>
      </section>

      <!-- ================= SEGURANÇA ================= -->
      <section class="bg-white py-20 sm:py-24" aria-labelledby="titulo-seguranca">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <p class="text-sm font-bold tracking-widest text-marca-700 uppercase">
            Privacidade e segurança
          </p>
          <h2
            id="titulo-seguranca"
            class="mt-2 max-w-3xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
          >
            Dados de famílias vulneráveis tratados com respeito.
          </h2>
          <ul class="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            @for (item of seguranca; track item.titulo) {
              <li class="min-w-0 rounded-3xl border border-gray-200 p-6">
                <span
                  class="inline-flex size-11 items-center justify-center rounded-xl bg-marca-50 text-marca-700"
                >
                  <app-icone [nome]="item.icone" />
                </span>
                <h3 class="mt-4 text-lg font-bold">{{ item.titulo }}</h3>
                <p class="mt-1.5 text-gray-700">{{ item.texto }}</p>
              </li>
            }
          </ul>
        </div>
      </section>

      <!-- ================= ODS ================= -->
      <section class="bg-slate-50 py-20 sm:py-24" aria-labelledby="titulo-ods">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <p class="text-sm font-bold tracking-widest text-marca-700 uppercase">Impacto</p>
          <h2
            id="titulo-ods"
            class="mt-2 max-w-3xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
          >
            Alinhado aos Objetivos de Desenvolvimento Sustentável.
          </h2>
          <div class="mt-12 grid gap-5 md:grid-cols-2">
            <article
              class="flex min-w-0 flex-col gap-5 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-200 sm:flex-row sm:p-8"
            >
              <span
                class="inline-flex size-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#dda63a] font-extrabold text-gray-950"
              >
                <span class="text-xs tracking-wider">ODS</span
                ><span class="text-3xl leading-none">2</span>
              </span>
              <div class="min-w-0">
                <h3 class="text-xl font-bold">Fome Zero · meta 2.1</h3>
                <p class="mt-2 text-gray-700">
                  A trava de uma cesta por família por mês distribui o alimento de forma justa:
                  ninguém recebe em dobro enquanto outra família fica sem.
                </p>
              </div>
            </article>
            <article
              class="flex min-w-0 flex-col gap-5 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-200 sm:flex-row sm:p-8"
            >
              <span
                class="inline-flex size-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#bf8b2e] font-extrabold text-gray-950"
              >
                <span class="text-xs tracking-wider">ODS</span
                ><span class="text-3xl leading-none">12</span>
              </span>
              <div class="min-w-0">
                <h3 class="text-xl font-bold">Consumo responsável · meta 12.3</h3>
                <p class="mt-2 text-gray-700">
                  O alerta FEFO põe no topo o que vence primeiro. O alimento doado sai da prateleira
                  antes de estragar, e cada descarte fica registrado.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- ================= TECNOLOGIA ================= -->
      <section class="bg-white py-20 sm:py-24" aria-labelledby="titulo-tecnologia">
        <div class="mx-auto max-w-6xl px-4 sm:px-6">
          <p class="text-sm font-bold tracking-widest text-marca-700 uppercase">Por dentro</p>
          <h2
            id="titulo-tecnologia"
            class="mt-2 max-w-3xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
          >
            Código aberto, testado a cada mudança.
          </h2>
          <p class="mt-4 max-w-2xl text-lg text-gray-700">
            PWA offline-first: cada registro é salvo primeiro no aparelho e sincronizado com a nuvem
            quando o sinal volta. Toda mudança passa por Pull Request e por uma pipeline de
            integração contínua.
          </p>
          <ul class="mt-8 flex flex-wrap gap-2.5" aria-label="Tecnologias usadas">
            @for (tec of tecnologias; track tec) {
              <li
                class="rounded-full border-2 border-gray-300 bg-slate-50 px-4 py-1.5 font-semibold text-gray-800"
              >
                {{ tec }}
              </li>
            }
          </ul>
        </div>
      </section>

      <!-- ================= CHAMADA FINAL ================= -->
      <section class="bg-white px-4 pb-20 sm:px-6 sm:pb-24" aria-labelledby="titulo-chamada">
        <div
          class="brilho relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-6 py-14 text-center text-white sm:px-12"
        >
          <div class="pontilhado pointer-events-none absolute inset-0" aria-hidden="true"></div>
          <h2
            id="titulo-chamada"
            class="relative text-3xl font-extrabold tracking-tight text-balance text-white sm:text-4xl"
          >
            Veja funcionando agora.
          </h2>
          <p class="relative mx-auto mt-4 max-w-xl text-lg text-blue-100">
            {{
              auth.modoDemonstracao
                ? 'Modo demonstração com dados fictícios: entre como coordenadora ou voluntário, sem cadastro.'
                : 'Entre com a conta criada pela coordenação do Instituto.'
            }}
          </p>
          <div class="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <a
              routerLink="/login"
              class="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 text-lg font-bold text-gray-950 hover:bg-amber-300"
            >
              {{ rotuloAcao() }}
              <app-icone nome="seta-direita" />
            </a>
          </div>
        </div>
      </section>

      <footer class="border-t border-gray-200 bg-slate-50">
        <div
          class="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-gray-700 sm:flex-row sm:items-center sm:justify-between sm:px-6"
        >
          <p class="min-w-0">
            <strong class="text-gray-900">Mãos Unidas Gestão</strong> — projeto acadêmico de Projeto
            de Software para o Instituto Mãos Unidas do Bairro (Mangabeira, João Pessoa – PB). Todos
            os dados exibidos são fictícios.
          </p>
          <a
            [href]="repositorio"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-2 font-semibold text-marca-800 underline underline-offset-4"
          >
            Código no GitHub <span class="sr-only">(abre em nova aba)</span>
          </a>
        </div>
      </footer>
    </div>
  `,
})
export class SobrePage {
  protected readonly auth = inject(AuthService);
  protected readonly repositorio = URL_REPOSITORIO;

  protected readonly resultado = signal<'aprovada' | 'bloqueada'>('aprovada');
  protected readonly tonsDeCinza = signal(false);

  /** Quem já tem sessão no aparelho vai direto ao app; o login redireciona sozinho. */
  protected readonly rotuloEntrar = computed(() =>
    this.auth.usuario() ? 'Abrir o app' : 'Entrar',
  );
  protected readonly rotuloAcao = computed(() => {
    if (this.auth.usuario()) return 'Abrir o aplicativo';
    return this.auth.modoDemonstracao ? 'Testar a demonstração' : 'Entrar no sistema';
  });

  protected readonly imagensResultado = [
    {
      chave: 'aprovada',
      src: 'sobre/tela-aprovada.webp',
      alt: 'Resultado aprovado: Cesta Registrada com Sucesso para Maria José da Conceição, salvo offline, seguido dos alertas de validade do estoque em ordem FEFO.',
    },
    {
      chave: 'bloqueada',
      src: 'sobre/tela-bloqueada.webp',
      alt: 'Resultado bloqueado: Entrega Bloqueada, família já retirou cesta neste mês — Severina Oliveira Santos já recebeu cesta em Dezembro/2026.',
    },
  ] as const;

  protected readonly destaquesHeroi = [
    'Funciona offline',
    'CPF nunca salvo completo',
    'Lighthouse 100 em acessibilidade',
  ];

  protected readonly contrastes: Contraste[] = [
    {
      icone: 'cesta',
      titulo: 'Entrega de cestas',
      antes:
        'Lista impressa desatualizada: uma família retirava duas vezes no mês enquanto outra ficava sem.',
      agora:
        'Trava de 1 cesta por família por mês, conferida no celular e de novo no banco de dados.',
    },
    {
      icone: 'caixa',
      titulo: 'Estoque doado',
      antes: 'Caderno de validades: leite e feijão venciam esquecidos no fundo da prateleira.',
      agora:
        'Alerta FEFO: o que vence primeiro aparece no topo, em vermelho, amarelo ou verde, com ícone e texto.',
    },
    {
      icone: 'calendario',
      titulo: 'Escala de voluntários',
      antes: 'Confirmações perdidas no grupo de WhatsApp e mutirão com gente de menos.',
      agora: 'Turnos no app, presença confirmada em um toque e aviso de “Falta de equipe”.',
    },
    {
      icone: 'sem-sinal',
      titulo: 'Galpão sem sinal',
      antes: 'Sem internet, nenhum sistema on-line funcionaria na hora da entrega.',
      agora: 'Tudo é salvo no aparelho e sincroniza sozinho quando a conexão volta.',
    },
  ];

  protected readonly passos: Passo[] = [
    {
      numero: 1,
      titulo: 'Busque a família',
      texto:
        'Por nome ou parte do CPF, sem se preocupar com acentos. O selo já avisa quem está apta e quem já recebeu a cesta do mês.',
      imagem: 'sobre/tela-busca.webp',
      alt: 'Tela Registrar Entrega de Cesta com o campo de busca e dois cartões: Maria José da Conceição com Status Ativa e Severina Oliveira Santos com o aviso Já recebeu a cesta de Dezembro/2026.',
    },
    {
      numero: 2,
      titulo: 'Confirme a entrega',
      texto:
        'Um cartão resume responsável, CPF mascarado e bairro. Um botão grande registra a cesta — mesmo offline.',
      imagem: 'sobre/tela-familia.webp',
      alt: 'Bloco Família selecionada com responsável Maria José da Conceição, CPF mascarado, bairro Mangabeira IV, campo de observação opcional e botão Confirmar Entrega de Cesta.',
    },
    {
      numero: 3,
      titulo: 'Veja o resultado',
      texto:
        'Aprovada ou bloqueada na hora, com o motivo por escrito e os lotes que devem sair primeiro do estoque.',
      imagem: '',
      alt: '',
    },
  ];

  protected readonly recursosAcessibilidade = [
    'Botões de 48 a 56 px, fáceis de tocar em pé',
    'Contraste WCAG AA em todos os textos',
    'Zoom de 200% sem rolagem lateral',
    'Leitor de tela anuncia cada resultado',
  ];

  protected readonly selosDemonstracao: Selo[] = [
    { tipo: 'perigo', texto: 'Leite em Pó — vence em 4 dias' },
    { tipo: 'atencao', texto: 'Feijão Carioca — vence em 15 dias' },
    { tipo: 'sucesso', texto: 'Arroz Branco — vence em 45 dias' },
    { tipo: 'perigo', texto: 'Entrega bloqueada: já retirou no mês', icone: 'bloqueado' },
  ];

  protected readonly numeros: Numero[] = [
    { valor: '0,8 s', rotulo: 'para abrir sem internet, direto do aparelho' },
    { valor: '2,3 s', rotulo: 'até a tela responder num 4G lento' },
    { valor: '100', rotulo: 'pontos de acessibilidade no Lighthouse' },
    { valor: '92%', rotulo: 'de cobertura com 144 testes automatizados' },
  ];

  protected readonly seguranca: { icone: NomeIcone; titulo: string; texto: string }[] = [
    {
      icone: 'cadeado',
      titulo: 'CPF protegido',
      texto: 'Vira código irreversível (hash) e só aparece mascarado: ***.482.914-**.',
    },
    {
      icone: 'pessoas',
      titulo: 'Só a equipe entra',
      texto: 'Sem cadastro aberto: a coordenação cria as contas dos voluntários.',
    },
    {
      icone: 'bloqueado',
      titulo: 'Regras no banco',
      texto: 'Cada pessoa só acessa o que o seu perfil permite, mesmo fora do app.',
    },
    {
      icone: 'casa',
      titulo: 'Dado mínimo',
      texto: 'Sem renda, endereço completo ou histórico médico — só o necessário para entregar.',
    },
  ];

  protected readonly tecnologias = [
    'Angular 22',
    'TypeScript',
    'PWA + Service Worker',
    'Dexie / IndexedDB',
    'Supabase',
    'PostgreSQL + RLS',
    'Tailwind CSS 4',
    'Vercel',
    'Vitest',
    'Playwright + axe',
    'GitHub Actions',
  ];

  constructor() {
    // Restaura a sessão (se houver) só para ajustar o texto dos botões.
    void this.auth.inicializar();
  }
}
