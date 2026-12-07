import { Injectable, inject } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CONFIGURACAO_APP } from '../config/app-config';

export const CHAVE_ARMAZENAMENTO_AUTH = 'mug-auth';

/**
 * Adaptador do Supabase (Auth + PostgREST). O SDK é carregado sob demanda para manter
 * o pacote inicial leve (meta de TTI ≤ 2,5 s em 4G lento). Todas as consultas usam o
 * construtor de consultas do SDK, que é parametrizado (sem SQL concatenado — OWASP A03).
 */
@Injectable({ providedIn: 'root' })
export class ClienteSupabaseService {
  private readonly config = inject(CONFIGURACAO_APP);
  private promessa: Promise<SupabaseClient> | null = null;

  get habilitado(): boolean {
    return this.config.modo === 'nuvem';
  }

  obter(): Promise<SupabaseClient> {
    if (!this.habilitado) return Promise.reject(new Error('NUVEM_DESABILITADA'));
    this.promessa ??= import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(this.config.supabaseUrl, this.config.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storageKey: CHAVE_ARMAZENAMENTO_AUTH,
        },
      }),
    );
    return this.promessa;
  }
}
