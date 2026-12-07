import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import {
  type ApplicationConfig,
  ErrorHandler,
  LOCALE_ID,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';
import { TratadorErrosGlobal } from './core/errors/tratador-erros-global';
import { EstrategiaTitulo } from './core/ui/estrategia-titulo';

registerLocaleData(localePt);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ anchorScrolling: 'enabled' })),
    { provide: ErrorHandler, useClass: TratadorErrosGlobal },
    { provide: TitleStrategy, useClass: EstrategiaTitulo },
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      // Registra logo após a primeira tela ficar estável (offline o quanto antes).
      registrationStrategy: 'registerWhenStable:5000',
    }),
  ],
};
