import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import {
  HORARIO_PERIODO,
  ROTULO_CONFIRMACAO,
  ROTULO_FUNCAO,
  ROTULO_PERIODO,
  type ConfirmacaoPresenca,
  type GrupoTurno,
  type SituacaoEquipe,
  type TurnoComVoluntario,
} from '../../core/models';
import { MAXIMO_CONFIRMADOS, MINIMO_CONFIRMADOS } from '../../core/services/escala.regras';
import { EscalaService } from '../../core/services/escala.service';
import { AvisosService } from '../../core/ui/avisos.service';
import { formatarDataLonga } from '../../core/utils/datas';
import { pluralizar } from '../../core/utils/texto';
import { CabecalhoPagina } from '../../shared/components/cabecalho-pagina';
import { Dialogo } from '../../shared/components/dialogo';
import { Icone, type NomeIcone } from '../../shared/components/icone';
import { SeloStatus, type TipoSelo } from '../../shared/components/selo-status';

const SELO_CONFIRMACAO: Record<ConfirmacaoPresenca, { tipo: TipoSelo; icone: NomeIcone }> = {
  confirmado: { tipo: 'sucesso', icone: 'ok' },
  pendente: { tipo: 'atencao', icone: 'relogio' },
  ausente: { tipo: 'perigo', icone: 'bloqueado' },
};

const SELO_EQUIPE: Record<SituacaoEquipe, { tipo: TipoSelo; texto: string }> = {
  falta: { tipo: 'perigo', texto: 'Falta de equipe' },
  adequada: { tipo: 'sucesso', texto: 'Equipe adequada' },
  excesso: { tipo: 'atencao', texto: 'Excesso de equipe' },
};

interface DiaEscala {
  data: string;
  titulo: string;
  grupos: GrupoTurno[];
}

/** Escala de Voluntários (RF04): turnos, equipe por função e confirmação em um toque. */
@Component({
  selector: 'app-escala-page',
  imports: [RouterLink, CabecalhoPagina, Icone, SeloStatus, Dialogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="conteiner-pagina">
      <app-cabecalho-pagina
        titulo="Escala de Voluntários"
        [subtitulo]="'Equipe ideal por função: de ' + minimo + ' a ' + maximo + ' voluntários confirmados.'"
      />

      @if (auth.ehCoordenadora()) {
        <a routerLink="/escala/novo-turno" class="botao-primario mb-5">
          <app-icone nome="mais" />
          Novo Turno
        </a>
      }

      @if (dias().length === 0) {
        <p class="cartao text-gray-700">Nenhum turno agendado a partir de hoje.</p>
      }

      <div class="flex flex-col gap-6">
        @for (dia of dias(); track dia.data) {
          <section [attr.aria-labelledby]="'dia-' + dia.data">
            <h2 [id]="'dia-' + dia.data" class="mb-3 titulo-secao">{{ dia.titulo }}</h2>
            <div class="flex flex-col gap-4">
              @for (g of dia.grupos; track g.chave) {
                <article class="cartao" [attr.aria-labelledby]="'grupo-' + g.chave">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <h3 [id]="'grupo-' + g.chave" class="text-lg">
                      {{ periodo[g.periodo] }} ({{ horario[g.periodo] }}) — {{ funcao[g.funcao_alocada] }}
                    </h3>
                    <app-selo-status [tipo]="equipe[g.situacao].tipo" [texto]="equipe[g.situacao].texto" />
                  </div>
                  <p class="mt-1 text-base text-gray-800">
                    {{ contagem(g) }}
                  </p>
                  <ul class="mt-3 flex flex-col divide-y divide-gray-200">
                    @for (e of g.escalados; track e.id) {
                      <li class="flex flex-col gap-2 py-3">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <span class="font-semibold">
                            {{ e.nome_voluntario }}
                            @if (e.voluntario_id === auth.usuario()?.id) {
                              <span class="font-normal">(você)</span>
                            }
                          </span>
                          <app-selo-status
                            [tipo]="seloConfirmacao[e.confirmacao_presenca].tipo"
                            [icone]="seloConfirmacao[e.confirmacao_presenca].icone"
                            [texto]="rotuloConfirmacao[e.confirmacao_presenca]"
                          />
                        </div>
                        @if (podeAlterar(e)) {
                          <div class="flex flex-wrap gap-2">
                            @if (e.confirmacao_presenca !== 'confirmado') {
                              <button
                                type="button"
                                class="botao-compacto grow basis-36 border-sucesso-borda text-sucesso-texto"
                                (click)="alterar(e, 'confirmado')"
                              >
                                <app-icone nome="ok" tamanho="p" />
                                {{ e.voluntario_id === auth.usuario()?.id ? 'Confirmar Presença' : 'Marcar presente' }}
                                <span class="sr-only"> — {{ e.nome_voluntario }}</span>
                              </button>
                            }
                            @if (e.confirmacao_presenca !== 'ausente') {
                              <button
                                type="button"
                                class="botao-compacto grow basis-36 border-perigo-borda text-perigo-texto"
                                (click)="alterar(e, 'ausente')"
                              >
                                <app-icone nome="bloqueado" tamanho="p" />
                                {{ e.voluntario_id === auth.usuario()?.id ? 'Não Poderei Ir' : 'Marcar ausente' }}
                                <span class="sr-only"> — {{ e.nome_voluntario }}</span>
                              </button>
                            }
                            @if (auth.ehCoordenadora()) {
                              <button type="button" class="botao-compacto flex-none" (click)="removendo.set(e)">
                                <app-icone nome="lixeira" tamanho="p" />
                                Remover
                                <span class="sr-only"> {{ e.nome_voluntario }} deste turno</span>
                              </button>
                            }
                          </div>
                        }
                      </li>
                    }
                  </ul>
                </article>
              }
            </div>
          </section>
        }
      </div>
    </div>

    <app-dialogo
      [aberto]="!!removendo()"
      titulo="Remover da escala?"
      [descricao]="removendo() ? removendo()!.nome_voluntario + ' será retirado(a) deste turno.' : ''"
      (fechar)="removendo.set(null)"
    >
      <div class="flex flex-col gap-3">
        <button type="button" class="botao-perigo" (click)="remover()">Remover</button>
        <button type="button" class="botao-secundario" (click)="removendo.set(null)">Cancelar</button>
      </div>
    </app-dialogo>
  `,
})
export class EscalaPage {
  protected readonly auth = inject(AuthService);
  private readonly escala = inject(EscalaService);
  private readonly avisos = inject(AvisosService);

  protected readonly minimo = MINIMO_CONFIRMADOS;
  protected readonly maximo = MAXIMO_CONFIRMADOS;
  protected readonly periodo = ROTULO_PERIODO;
  protected readonly horario = HORARIO_PERIODO;
  protected readonly funcao = ROTULO_FUNCAO;
  protected readonly rotuloConfirmacao = ROTULO_CONFIRMACAO;
  protected readonly seloConfirmacao = SELO_CONFIRMACAO;
  protected readonly equipe = SELO_EQUIPE;
  protected readonly removendo = signal<TurnoComVoluntario | null>(null);

  protected readonly dias = computed<DiaEscala[]>(() => {
    const porDia = new Map<string, GrupoTurno[]>();
    for (const g of this.escala.grupos()) {
      const lista = porDia.get(g.data_turno) ?? [];
      lista.push(g);
      porDia.set(g.data_turno, lista);
    }
    return [...porDia.entries()].map(([data, grupos]) => ({ data, titulo: formatarDataLonga(data), grupos }));
  });

  protected contagem(g: GrupoTurno): string {
    return [
      pluralizar(g.confirmados, 'confirmado', 'confirmados'),
      pluralizar(g.pendentes, 'pendente', 'pendentes'),
      pluralizar(g.ausentes, 'ausente', 'ausentes'),
    ].join(' · ');
  }

  protected podeAlterar(e: TurnoComVoluntario): boolean {
    return this.auth.ehCoordenadora() || e.voluntario_id === this.auth.usuario()?.id;
  }

  protected async alterar(e: TurnoComVoluntario, confirmacao: ConfirmacaoPresenca): Promise<void> {
    await this.escala.alterarConfirmacao(e.id, confirmacao);
    this.avisos.sucesso(
      confirmacao === 'confirmado'
        ? `Presença de ${e.nome_voluntario} confirmada.`
        : `${e.nome_voluntario} marcado(a) como ausente.`,
    );
  }

  protected async remover(): Promise<void> {
    const e = this.removendo();
    this.removendo.set(null);
    if (!e) return;
    await this.escala.removerTurno(e.id);
    this.avisos.sucesso(`${e.nome_voluntario} removido(a) do turno.`);
  }
}
