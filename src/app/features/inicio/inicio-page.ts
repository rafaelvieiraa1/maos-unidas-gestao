import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { HORARIO_PERIODO, ROTULO_FUNCAO, ROTULO_PERFIL } from '../../core/models';
import { EntregaService } from '../../core/services/entrega.service';
import { EscalaService } from '../../core/services/escala.service';
import { EstoqueService } from '../../core/services/estoque.service';
import { FamiliaService } from '../../core/services/familia.service';
import { RelogioService } from '../../core/services/relogio.service';
import { SincronizacaoService } from '../../core/services/sincronizacao.service';
import { AvisosService } from '../../core/ui/avisos.service';
import { diaDaSemanaCurto, diasEntre, formatarDataBr, nomeMesAno } from '../../core/utils/datas';
import { pluralizar } from '../../core/utils/texto';
import { Dialogo } from '../../shared/components/dialogo';
import { Icone } from '../../shared/components/icone';
import { SeloConexao } from '../../shared/components/selo-conexao';
import { SeloStatus } from '../../shared/components/selo-status';

/** TELA 1 — Entrada principal e menu inicial. */
@Component({
  selector: 'app-inicio-page',
  imports: [RouterLink, Icone, SeloConexao, SeloStatus, Dialogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="conteiner-pagina flex flex-col gap-5">
      <header class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-2xl" tabindex="-1">Mãos Unidas Gestão</h1>
          <p class="mt-1 text-lg text-gray-800">Olá, {{ saudacao() }}</p>
        </div>
        <button type="button" class="botao-compacto shrink-0" (click)="pedirSaida()">
          <app-icone nome="sair" tamanho="p" />
          Sair
        </button>
      </header>

      <app-selo-conexao />

      @for (c of conflitos(); track c.id) {
        <section class="rounded-2xl border-2 border-perigo-borda bg-perigo-fundo p-3 text-perigo-texto" role="alert">
          <p class="flex gap-2 font-bold">
            <app-icone nome="alerta" />
            <span>Entrega duplicada detectada na sincronização</span>
          </p>
          <p class="mt-1">{{ c.texto }}</p>
          <button type="button" class="botao-compacto mt-3 w-full" (click)="arquivarConflito(c.id)">Entendi, registrar ciência</button>
        </section>
      }

      <section class="cartao flex flex-col gap-3" aria-labelledby="titulo-escala">
        <h2 id="titulo-escala" class="flex items-center gap-2 titulo-secao">
          <app-icone nome="calendario" />
          {{ tituloEscala() }}
        </h2>
        @if (turno(); as t) {
          <p class="text-lg font-semibold">{{ textoTurno() }}</p>
          <p class="text-base text-gray-700">{{ dataTurno() }}</p>
          @if (minhaAlocacao(); as minha) {
            @if (minha.confirmacao_presenca === 'confirmado') {
              <app-selo-status tipo="sucesso" texto="Sua presença está confirmada" />
            } @else {
              @if (minha.confirmacao_presenca === 'ausente') {
                <app-selo-status tipo="perigo" icone="bloqueado" texto="Você avisou que não poderá ir" />
              }
              <button type="button" class="botao-sucesso botao-grande" [disabled]="confirmando()" (click)="confirmarPresenca(minha.id)">
                <app-icone nome="ok" />
                Confirmar Minha Presença
              </button>
            }
          } @else {
            <p class="text-base text-gray-700">Você não está escalado(a) neste turno.</p>
          }
        } @else {
          <p class="text-base text-gray-700">Nenhum turno agendado a partir de hoje.</p>
        }
      </section>

      <nav aria-label="Menu principal">
        <ul class="flex flex-col gap-3">
          <li>
            <a
              routerLink="/entregas/nova"
              class="flex min-h-20 items-center gap-4 rounded-2xl border-2 border-marca-800 bg-marca-700 p-4 text-white shadow-md hover:bg-marca-800"
            >
              <span class="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/15 max-[320px]:hidden">
                <app-icone nome="cesta" tamanho="g" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block text-xl font-bold">Registrar Entrega de Cesta</span>
                <span class="block text-base">Buscar família e confirmar a retirada do mês</span>
              </span>
              <app-icone nome="seta-direita" class="max-[320px]:hidden" />
            </a>
          </li>
          <li>
            <a routerLink="/estoque" class="cartao flex min-h-16 items-center gap-4 border-2 border-gray-400 hover:border-marca-700">
              <span class="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-marca-50 text-marca-800 max-[320px]:hidden">
                <app-icone nome="caixa" tamanho="g" />
              </span>
              <span class="flex min-w-0 flex-1 flex-col gap-1.5">
                <span class="text-lg font-bold">Estoque e Validades (FEFO)</span>
                @if (resumo().vermelho > 0) {
                  <app-selo-status tipo="perigo" [texto]="textoVermelho()" />
                } @else if (resumo().amarelo > 0) {
                  <app-selo-status tipo="atencao" [texto]="textoAmarelo()" />
                } @else {
                  <span class="text-base text-gray-700">Nenhum lote perto de vencer</span>
                }
              </span>
              <app-icone nome="seta-direita" class="max-[320px]:hidden" />
            </a>
          </li>
          <li>
            <a routerLink="/escala" class="cartao flex min-h-16 items-center gap-4 border-2 border-gray-400 hover:border-marca-700">
              <span class="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-marca-50 text-marca-800 max-[320px]:hidden">
                <app-icone nome="pessoas" tamanho="g" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block text-lg font-bold">Escala de Voluntários</span>
                <span class="block text-base text-gray-700">Turnos e confirmações de presença</span>
              </span>
              <app-icone nome="seta-direita" class="max-[320px]:hidden" />
            </a>
          </li>
        </ul>
      </nav>

      <section aria-labelledby="titulo-mais">
        <h2 id="titulo-mais" class="mb-2 text-lg">Mais opções</h2>
        <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <li>
            <a routerLink="/familias" class="botao-secundario">
              <app-icone nome="casa" tamanho="p" />
              Famílias Cadastradas ({{ totalFamilias() }})
            </a>
          </li>
          @if (auth.ehCoordenadora()) {
            <li>
              <a routerLink="/voluntarios" class="botao-secundario">
                <app-icone nome="pessoas" tamanho="p" />
                Voluntários
              </a>
            </li>
          }
        </ul>
        <p class="mt-4 text-sm text-gray-700">
          Atendidas em {{ mesAtual() }}: {{ atendidasNoMes() }} de {{ familiasAtivas() }} famílias ativas.
        </p>
      </section>
    </div>

    <app-dialogo
      [aberto]="dialogoSaida()"
      titulo="Sair do aplicativo?"
      [descricao]="descricaoSaida()"
      (fechar)="dialogoSaida.set(false)"
    >
      <div class="flex flex-col gap-3">
        @if (pendentesAoSair() > 0 && sync.online() && !sync.modoDemonstracao) {
          <button type="button" class="botao-primario" [disabled]="saindo()" (click)="sincronizarESair()">
            Sincronizar e sair
          </button>
        }
        <button type="button" class="botao-perigo" [disabled]="saindo()" (click)="sair()">
          {{ pendentesAoSair() > 0 ? 'Sair e apagar dados do aparelho' : 'Sair' }}
        </button>
        <button type="button" class="botao-secundario" (click)="dialogoSaida.set(false)">Cancelar</button>
      </div>
    </app-dialogo>
  `,
})
export class InicioPage {
  protected readonly auth = inject(AuthService);
  protected readonly sync = inject(SincronizacaoService);
  private readonly escala = inject(EscalaService);
  private readonly estoque = inject(EstoqueService);
  private readonly entregas = inject(EntregaService);
  private readonly familias = inject(FamiliaService);
  private readonly relogio = inject(RelogioService);
  private readonly avisos = inject(AvisosService);
  private readonly router = inject(Router);

  protected readonly saudacao = computed(() => {
    const u = this.auth.usuario();
    return u ? `${u.nome} (${ROTULO_PERFIL[u.perfil]})` : '';
  });

  // ---- Escala
  protected readonly turno = this.escala.turnoEmDestaque;
  protected readonly minhaAlocacao = this.escala.minhaAlocacaoEmDestaque;
  protected readonly confirmando = signal(false);
  protected readonly tituloEscala = computed(() =>
    this.turno()?.data_turno === this.relogio.hoje() ? 'Escala do Dia' : 'Próximo Turno',
  );
  protected readonly textoTurno = computed(() => {
    const t = this.turno();
    if (!t) return '';
    const confirmados = pluralizar(t.confirmados, 'voluntário confirmado', 'voluntários confirmados');
    return `${diaDaSemanaCurto(t.data_turno)}, ${HORARIO_PERIODO[t.periodo]} — ${ROTULO_FUNCAO[t.funcao_alocada]} (${confirmados})`;
  });
  protected readonly dataTurno = computed(() => {
    const t = this.turno();
    if (!t) return '';
    const dias = diasEntre(this.relogio.hoje(), t.data_turno);
    const quando = dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : `daqui a ${dias} dias`;
    return `${formatarDataBr(t.data_turno)} (${quando})`;
  });

  // ---- Estoque
  protected readonly resumo = this.estoque.resumo;
  protected readonly textoVermelho = computed(() => {
    const n = this.resumo().vermelho;
    return `${pluralizar(n, 'lote vence', 'lotes vencem')} em até 7 dias`;
  });
  protected readonly textoAmarelo = computed(() => {
    const n = this.resumo().amarelo;
    return `${pluralizar(n, 'lote vence', 'lotes vencem')} em até 20 dias`;
  });

  // ---- Famílias / entregas
  protected readonly totalFamilias = computed(() => this.familias.familias().length);
  protected readonly familiasAtivas = computed(() => this.familias.familias().filter((f) => f.status === 'ativo').length);
  protected readonly mesAtual = computed(() => nomeMesAno(this.relogio.mesAtual()));
  protected readonly atendidasNoMes = computed(() => {
    const mes = this.relogio.mesAtual();
    let total = 0;
    for (const e of this.entregas.ultimaEntregaPorFamilia().values()) if (e.mes_referencia === mes) total++;
    return total;
  });
  protected readonly conflitos = computed(() => {
    const nomes = new Map(this.familias.familias().map((f) => [f.id, f.nome_responsavel]));
    return this.entregas.conflitos().map((e) => ({
      id: e.id,
      texto:
        e.conflito === 'ja_atendida_no_mes'
          ? `${nomes.get(e.familia_id) ?? 'Uma família'} recebeu cesta em ${formatarDataBr(e.data_entrega)}, mas outra entrega do mesmo mês já havia sido registrada em outro aparelho. Verifique com a equipe.`
          : `A entrega de ${formatarDataBr(e.data_entrega)} (${nomes.get(e.familia_id) ?? 'família'}) foi recusada pela nuvem. Verifique com a coordenação.`,
    }));
  });

  // ---- Saída
  protected readonly dialogoSaida = signal(false);
  protected readonly pendentesAoSair = signal(0);
  protected readonly saindo = signal(false);
  protected readonly descricaoSaida = computed(() => {
    const n = this.pendentesAoSair();
    return n > 0
      ? `Atenção: ${pluralizar(n, 'registro ainda não foi enviado', 'registros ainda não foram enviados')} para a nuvem. Ao sair, os dados deste aparelho são apagados por segurança.`
      : 'Sua sessão será encerrada e os dados salvos neste aparelho serão apagados por segurança.';
  });

  protected async confirmarPresenca(turnoId: string): Promise<void> {
    this.confirmando.set(true);
    try {
      await this.escala.confirmarPresenca(turnoId);
      this.avisos.sucesso('Presença confirmada. Obrigado!');
    } finally {
      this.confirmando.set(false);
    }
  }

  protected async arquivarConflito(id: string): Promise<void> {
    await this.entregas.arquivarConflito(id);
    this.avisos.info('Ciência registrada.');
  }

  protected async pedirSaida(): Promise<void> {
    this.pendentesAoSair.set(await this.auth.contarPendentes());
    this.dialogoSaida.set(true);
  }

  protected async sincronizarESair(): Promise<void> {
    this.saindo.set(true);
    try {
      const ok = await this.sync.sincronizarAgora();
      const restantes = await this.auth.contarPendentes();
      if (!ok || restantes > 0) {
        this.pendentesAoSair.set(restantes);
        this.avisos.atencao('Não foi possível enviar tudo. Tente de novo ou saia mesmo assim.');
        return;
      }
      await this.sair();
    } finally {
      this.saindo.set(false);
    }
  }

  protected async sair(): Promise<void> {
    this.saindo.set(true);
    try {
      this.dialogoSaida.set(false);
      await this.auth.sair();
      await this.router.navigateByUrl('/login');
      this.avisos.info('Você saiu com segurança.');
    } finally {
      this.saindo.set(false);
    }
  }
}
