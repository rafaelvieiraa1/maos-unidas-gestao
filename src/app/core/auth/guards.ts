import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AvisosService } from '../ui/avisos.service';
import { AuthService } from './auth.service';

/** Aceita apenas caminhos internos (evita redirecionamento aberto). */
export function caminhoInternoSeguro(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  if (!valor.startsWith('/') || valor.startsWith('//') || valor.includes('\\')) return null;
  return valor;
}

/** OWASP A01 — nenhuma tela é acessível sem autenticação. */
export const autenticadoGuard: CanActivateFn = async (_rota, estado) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.inicializar();
  if (auth.usuario()) return true;
  const retorno = estado.url && estado.url !== '/' ? { retorno: estado.url } : undefined;
  return router.createUrlTree(['/login'], { queryParams: retorno });
};

/** Telas exclusivas da coordenação (criar turnos, cadastrar voluntários). */
export const coordenadoraGuard: CanActivateFn = async () => {
  // inject() só funciona antes do primeiro await (contexto de injeção).
  const auth = inject(AuthService);
  const router = inject(Router);
  const avisos = inject(AvisosService);
  await auth.inicializar();
  if (auth.ehCoordenadora()) return true;
  avisos.atencao('Apenas a coordenação pode acessar esta tela.');
  return router.createUrlTree(['/']);
};

/**
 * Tela de login: quem já está autenticado vai direto ao início — exceto quando a
 * sessão da nuvem expirou e é preciso entrar de novo para sincronizar (`?reautenticar=1`).
 */
export const visitanteGuard: CanActivateFn = async (rota) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.inicializar();
  if (!auth.usuario() || rota.queryParamMap.get('reautenticar') === '1') return true;
  return router.createUrlTree(['/']);
};
