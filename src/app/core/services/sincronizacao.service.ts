import { Injectable, computed, inject } from '@angular/core';
import { CONFIGURACAO_APP } from '../config/app-config';
import { ConectividadeService } from '../data/sync/conectividade.service';
import { type EstadoSincronizacao, MotorSincronizacaoService } from '../data/sync/motor-sincronizacao.service';
import { pluralizar } from '../utils/texto';

export type TipoSelo = 'sucesso' | 'atencao' | 'perigo' | 'info';
export type IconeSelo = 'nuvem-ok' | 'sem-sinal' | 'sincronizando' | 'alerta' | 'cadeado';

export interface DescricaoSelo {
  tipo: TipoSelo;
  icone: IconeSelo;
  texto: string;
  /** Mostrar botão "Sincronizar agora". */
  podeSincronizar: boolean;
  /** Mostrar botão "Entrar novamente". */
  precisaEntrar: boolean;
}

/** Texto do selo multimodal de conexão (Tela 1). Função pura para facilitar os testes. */
export function descreverSelo(
  estado: EstadoSincronizacao,
  online: boolean,
  pendentes: number,
): DescricaoSelo {
  const aguardando = `${pluralizar(pendentes, 'registro', 'registros')} aguardando sincronização`;
  const base = { podeSincronizar: false, precisaEntrar: false };

  if (estado === 'desabilitado' || !online || estado === 'offline') {
    return {
      ...base,
      tipo: 'atencao',
      icone: 'sem-sinal',
      texto: pendentes > 0 ? `Modo Offline Ativo — ${aguardando}` : 'Modo Offline Ativo — tudo salvo neste aparelho',
    };
  }
  if (estado === 'sessao_expirada') {
    return {
      ...base,
      tipo: 'perigo',
      icone: 'cadeado',
      precisaEntrar: true,
      texto:
        pendentes > 0
          ? `Sessão expirada — entre novamente para enviar ${pluralizar(pendentes, 'registro', 'registros')}`
          : 'Sessão expirada — entre novamente para sincronizar',
    };
  }
  if (estado === 'sincronizando') {
    return { ...base, tipo: 'info', icone: 'sincronizando', texto: 'Sincronizando com a nuvem…' };
  }
  if (estado === 'erro') {
    return {
      ...base,
      tipo: 'perigo',
      icone: 'alerta',
      podeSincronizar: true,
      texto: pendentes > 0 ? `Falha ao sincronizar — ${aguardando}` : 'Falha ao sincronizar — tente novamente',
    };
  }
  if (pendentes > 0) {
    return { ...base, tipo: 'atencao', icone: 'sincronizando', podeSincronizar: true, texto: `Online — ${aguardando}` };
  }
  return { ...base, tipo: 'sucesso', icone: 'nuvem-ok', texto: 'Online — todos os registros sincronizados' };
}

/** Fachada da sincronização para a camada de apresentação. */
@Injectable({ providedIn: 'root' })
export class SincronizacaoService {
  private readonly motor = inject(MotorSincronizacaoService);
  private readonly conectividade = inject(ConectividadeService);
  private readonly config = inject(CONFIGURACAO_APP);

  readonly modoDemonstracao = this.config.modo === 'demonstracao';
  readonly online = this.conectividade.online;
  readonly pendentes = this.motor.pendentes;
  readonly estado = this.motor.estado;
  readonly ultimaSincronizacao = this.motor.ultimaSincronizacao;

  readonly selo = computed(() => descreverSelo(this.estado(), this.online(), this.pendentes()));

  sincronizarAgora(): Promise<boolean> {
    return this.motor.sincronizar();
  }
}
