import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { of, switchMap } from 'rxjs';
import type { ResultadoEntrega } from '../../core/models';
import { EntregaService } from '../../core/services/entrega.service';
import { formatarDataBr, nomeMesAno, proximoMesReferencia } from '../../core/utils/datas';
import { Icone } from '../../shared/components/icone';
import { PainelFefo } from '../../shared/components/painel-fefo';

interface CartaoResultado {
  aprovado: boolean;
  titulo: string;
  detalhe: string;
  complemento: string;
  /** Explica o "Salvo offline" (validação com usuária: "isso sobe sozinho depois?"). */
  nota: string;
}

function descreverResultado(r: ResultadoEntrega, sincronizado: boolean): CartaoResultado {
  if (r.tipo === 'aprovada') {
    return {
      aprovado: true,
      titulo: 'Cesta Registrada com Sucesso',
      detalhe: `${r.familia.nome_responsavel} — ${formatarDataBr(r.entrega.data_entrega)} (${sincronizado ? 'Sincronizado com a nuvem' : 'Salvo offline'})`,
      complemento: `Próxima retirada liberada a partir de ${nomeMesAno(proximoMesReferencia(r.entrega.mes_referencia))}.`,
      nota: sincronizado ? '' : 'Fica guardado neste aparelho e é enviado sozinho para a nuvem quando a internet voltar.',
    };
  }
  const nome = r.familia?.nome_responsavel ?? 'Família';
  switch (r.motivo) {
    case 'ja_atendida':
      return {
        aprovado: false,
        titulo: 'Entrega Bloqueada: família já retirou cesta neste mês',
        detalhe: `${nome} já recebeu cesta em ${nomeMesAno(r.entregaExistente?.mes_referencia ?? '')}`,
        complemento: r.entregaExistente ? `Última entrega: ${formatarDataBr(r.entregaExistente.data_entrega)}.` : '',
        nota: '',
      };
    case 'familia_inativa':
      return {
        aprovado: false,
        titulo: 'Entrega Bloqueada: cadastro da família está inativo',
        detalhe: `${nome} está com o cadastro inativo.`,
        complemento: 'Procure a coordenação para reativar o cadastro.',
        nota: '',
      };
    default:
      return {
        aprovado: false,
        titulo: 'Entrega Bloqueada: família não encontrada',
        detalhe: 'O cadastro desta família não foi encontrado neste aparelho.',
        complemento: 'Volte e busque a família novamente.',
        nota: '',
      };
  }
}

/** TELA 3 — Alertas e resultados (feedback da entrega + painel FEFO). */
@Component({
  selector: 'app-resultado-entrega-page',
  imports: [RouterLink, Icone, PainelFefo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="conteiner-pagina flex flex-col gap-6">
      <h1 class="sr-only" tabindex="-1">Resultado da entrega e alertas de validade</h1>

      @if (cartao(); as c) {
        @if (c.aprovado) {
          <section class="rounded-2xl border-4 border-sucesso-borda bg-sucesso-fundo p-5 text-sucesso-texto" role="status">
            <div class="flex items-start gap-3">
              <app-icone nome="ok" tamanho="g" rotulo="Aprovada" />
              <div>
                <h2 class="text-xl text-sucesso-texto">{{ c.titulo }}</h2>
                <p class="mt-1 text-lg font-semibold">{{ c.detalhe }}</p>
                <p class="mt-1 text-base">{{ c.complemento }}</p>
                @if (c.nota) {
                  <p class="mt-2 flex gap-1.5 text-base">
                    <app-icone nome="sincronizando" tamanho="p" class="mt-0.5" />
                    <span class="min-w-0">{{ c.nota }}</span>
                  </p>
                }
              </div>
            </div>
          </section>
        } @else {
          <section class="rounded-2xl border-4 border-perigo-borda bg-perigo-fundo p-5 text-perigo-texto" role="alert">
            <div class="flex items-start gap-3">
              <app-icone nome="bloqueado" tamanho="g" rotulo="Bloqueada" />
              <div>
                <h2 class="text-xl text-perigo-texto">{{ c.titulo }}</h2>
                <p class="mt-1 text-lg font-semibold">{{ c.detalhe }}</p>
                @if (c.complemento) {
                  <p class="mt-1 text-base">{{ c.complemento }}</p>
                }
              </div>
            </div>
          </section>
        }
      } @else {
        <section class="cartao flex items-start gap-3" role="status">
          <app-icone nome="info" />
          <p>Nenhuma entrega registrada nesta sessão. Use "Nova Entrega" para registrar.</p>
        </section>
      }

      <section aria-labelledby="titulo-fefo">
        <h2 id="titulo-fefo" class="titulo-secao">Alertas de Validade do Estoque (FEFO)</h2>
        <p class="mb-3 text-base text-gray-700">Ordenado pela menor validade: retire primeiro os itens do topo.</p>
        <app-painel-fefo [limite]="5" />
        <a routerLink="/estoque" class="mt-3 inline-flex min-h-12 items-center gap-1 font-semibold text-marca-800 underline underline-offset-4">
          Ver estoque completo
          <app-icone nome="seta-direita" tamanho="p" />
        </a>
      </section>

      <div class="flex flex-col gap-3">
        <a routerLink="/entregas/nova" class="botao-primario botao-grande">
          <app-icone nome="cesta" />
          Nova Entrega
        </a>
        <a routerLink="/" class="botao-secundario">
          <app-icone nome="casa" />
          Voltar ao Início
        </a>
      </div>
    </div>
  `,
})
export class ResultadoEntregaPage {
  private readonly entregas = inject(EntregaService);

  private readonly resultado = this.entregas.ultimoResultado;

  /** Acompanha a entrega em tempo real: "Salvo offline" → "Sincronizado com a nuvem". */
  private readonly entregaAtual = toSignal(
    toObservable(this.resultado).pipe(
      switchMap((r) => (r?.tipo === 'aprovada' ? this.entregas.observarEntrega(r.entrega.id) : of(undefined))),
    ),
  );

  protected readonly cartao = computed(() => {
    const r = this.resultado();
    return r ? descreverResultado(r, this.entregaAtual()?.sincronizado ?? false) : null;
  });
}
