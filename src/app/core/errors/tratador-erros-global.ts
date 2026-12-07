import { ErrorHandler, Injectable, inject, isDevMode } from '@angular/core';
import { AvisosService } from '../ui/avisos.service';
import { mensagemAmigavel } from './mensagens-erro';

/**
 * ErrorHandler global (OWASP A05): toda exceção não tratada vira uma mensagem amigável
 * em português. Detalhes técnicos só aparecem no console em modo de desenvolvimento.
 */
@Injectable()
export class TratadorErrosGlobal implements ErrorHandler {
  private readonly avisos = inject(AvisosService);

  handleError(erro: unknown): void {
    const original = (erro as { rejection?: unknown })?.rejection ?? erro;
    if (isDevMode()) {
      console.error('[Mãos Unidas] Erro não tratado:', original);
    }
    this.avisos.erro(mensagemAmigavel(original));
  }
}
