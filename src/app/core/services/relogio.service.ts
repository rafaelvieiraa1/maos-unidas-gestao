import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { hojeIso, mesReferencia } from '../utils/datas';

/** Data de hoje e mês de referência atualizados automaticamente (virada do dia/mês com o app aberto). */
@Injectable({ providedIn: 'root' })
export class RelogioService {
  readonly hoje = signal(hojeIso());
  readonly mesAtual = signal(mesReferencia());

  constructor() {
    const id = setInterval(() => this.atualizar(), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  atualizar(agora: Date = new Date()): void {
    const hoje = hojeIso(agora);
    if (hoje !== this.hoje()) this.hoje.set(hoje);
    const mes = mesReferencia(agora);
    if (mes !== this.mesAtual()) this.mesAtual.set(mes);
  }
}
