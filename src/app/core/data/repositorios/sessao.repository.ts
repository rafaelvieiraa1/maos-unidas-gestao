import { Injectable, inject } from '@angular/core';
import type { PerfilAcesso, Voluntario } from '../../models';
import { BANCO_LOCAL } from '../banco-local';
import { semearDemonstracao } from '../seed/dados-demonstracao';
import { contarPendentes } from '../sync/motor-sincronizacao.service';

/** Último usuário validado neste aparelho (permite abrir o app sem internet). */
export interface SessaoLocal {
  id: string;
  nome: string;
  email: string;
  perfil: PerfilAcesso;
  /** Quando o acesso foi validado online pela última vez (ISO). */
  validadoEm: string;
}

const CHAVE_SESSAO = 'sessao_local';

@Injectable({ providedIn: 'root' })
export class SessaoRepository {
  private readonly db = inject(BANCO_LOCAL);

  async obter(): Promise<SessaoLocal | null> {
    return ((await this.db.meta.get(CHAVE_SESSAO))?.valor as SessaoLocal | undefined) ?? null;
  }

  async salvar(sessao: SessaoLocal, voluntario: Voluntario): Promise<void> {
    await this.db.transaction('rw', this.db.meta, this.db.voluntarios, async () => {
      await this.db.meta.put({ chave: CHAVE_SESSAO, valor: sessao });
      await this.db.voluntarios.put(voluntario);
    });
  }

  contarPendentes(): Promise<number> {
    return contarPendentes(this.db);
  }

  semearDemonstracao(): Promise<boolean> {
    return semearDemonstracao(this.db);
  }

  /** Apaga TODOS os dados locais (famílias, entregas, estoque, escala, sessão). */
  async limparTudo(): Promise<void> {
    await this.db.transaction('rw', this.db.tables, async () => {
      await Promise.all(this.db.tables.map((t) => t.clear()));
    });
  }
}
