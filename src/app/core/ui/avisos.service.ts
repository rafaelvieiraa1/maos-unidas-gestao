import { Injectable, signal } from '@angular/core';

export type TipoAviso = 'sucesso' | 'erro' | 'atencao' | 'info';

export interface Aviso {
  id: number;
  tipo: TipoAviso;
  mensagem: string;
}

/** Mensagens rápidas (toasts) anunciadas por leitores de tela via região `aria-live`. */
@Injectable({ providedIn: 'root' })
export class AvisosService {
  private proximoId = 1;
  readonly avisos = signal<Aviso[]>([]);

  mostrar(tipo: TipoAviso, mensagem: string, duracaoMs = 5000): void {
    const id = this.proximoId++;
    // Evita repetir a mesma mensagem empilhada.
    this.avisos.update((lista) => [...lista.filter((a) => a.mensagem !== mensagem), { id, tipo, mensagem }].slice(-3));
    if (duracaoMs > 0) setTimeout(() => this.fechar(id), duracaoMs);
  }

  sucesso(mensagem: string): void {
    this.mostrar('sucesso', mensagem);
  }

  erro(mensagem: string): void {
    this.mostrar('erro', mensagem, 7000);
  }

  atencao(mensagem: string): void {
    this.mostrar('atencao', mensagem, 6000);
  }

  info(mensagem: string): void {
    this.mostrar('info', mensagem);
  }

  fechar(id: number): void {
    this.avisos.update((lista) => lista.filter((a) => a.id !== id));
  }
}
