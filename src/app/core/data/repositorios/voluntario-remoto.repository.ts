import { Injectable, inject } from '@angular/core';
import type { PerfilAcesso } from '../../models';
import { ClienteSupabaseService } from '../cliente-supabase.service';

export interface DadosConvite {
  nome_completo: string;
  email: string;
  senha_provisoria: string;
  perfil_acesso: PerfilAcesso;
}

/**
 * Criação de contas de voluntários. Exige a chave `service_role`, por isso roda numa
 * Edge Function do Supabase (servidor) — a chave secreta nunca chega ao navegador.
 */
@Injectable({ providedIn: 'root' })
export class VoluntarioRemotoRepository {
  private readonly supabase = inject(ClienteSupabaseService);

  get disponivel(): boolean {
    return this.supabase.habilitado;
  }

  async convidar(dados: DadosConvite): Promise<string> {
    const sb = await this.supabase.obter();
    const { data, error } = await sb.functions.invoke<{ id: string }>('convidar-voluntario', { body: dados });
    if (error) {
      // FunctionsHttpError traz a resposta da função com a mensagem amigável.
      const resposta = (error as { context?: Response }).context;
      let mensagem: string | undefined;
      try {
        mensagem = resposta ? ((await resposta.json()) as { erro?: string }).erro : undefined;
      } catch {
        mensagem = undefined;
      }
      throw Object.assign(new Error(mensagem ?? error.message), { mensagemServidor: mensagem });
    }
    if (!data?.id) throw new Error('Resposta inválida do servidor');
    return data.id;
  }
}
