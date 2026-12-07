import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** Estado de rede do aparelho (eventos `online`/`offline` do navegador). */
@Injectable({ providedIn: 'root' })
export class ConectividadeService {
  readonly online = signal<boolean>(typeof navigator === 'undefined' ? true : navigator.onLine);

  constructor() {
    if (typeof window === 'undefined') return;
    const aoMudar = () => this.online.set(navigator.onLine);
    window.addEventListener('online', aoMudar);
    window.addEventListener('offline', aoMudar);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', aoMudar);
      window.removeEventListener('offline', aoMudar);
    });
  }
}
