import { InjectionToken } from '@angular/core';
import { ENV_GERADO } from '../../../environments/env.generated';

export type ModoOperacao = 'nuvem' | 'demonstracao';

export interface ConfiguracaoApp {
  /** `nuvem` quando há Supabase configurado; `demonstracao` roda 100% local. */
  readonly modo: ModoOperacao;
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
  /** Intervalo da sincronização periódica em segundo plano (ms). */
  readonly intervaloSincronizacaoMs: number;
  /** Por quantos dias um acesso já validado pode ser usado sem internet. */
  readonly diasMaximosOffline: number;
}

export function criarConfiguracao(
  env: { supabaseUrl: string; supabaseAnonKey: string } = ENV_GERADO,
): ConfiguracaoApp {
  const temNuvem = Boolean(env.supabaseUrl && env.supabaseAnonKey);
  return {
    modo: temNuvem ? 'nuvem' : 'demonstracao',
    supabaseUrl: env.supabaseUrl,
    supabaseAnonKey: env.supabaseAnonKey,
    intervaloSincronizacaoMs: 60_000,
    diasMaximosOffline: 14,
  };
}

export const CONFIGURACAO_APP = new InjectionToken<ConfiguracaoApp>('CONFIGURACAO_APP', {
  providedIn: 'root',
  factory: () => criarConfiguracao(),
});
