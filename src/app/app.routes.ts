import type { Routes } from '@angular/router';
import { autenticadoGuard, coordenadoraGuard, visitanteGuard } from './core/auth/guards';

/**
 * Rotas com carregamento sob demanda (lazy) — o pacote inicial fica pequeno (TTI ≤ 2,5 s).
 * Todas as telas, exceto o login e a apresentação pública (/sobre), exigem autenticação (OWASP A01).
 */
export const routes: Routes = [
  {
    path: 'login',
    title: 'Entrar',
    canActivate: [visitanteGuard],
    loadComponent: () => import('./features/auth/login-page').then((m) => m.LoginPage),
  },
  {
    // Página pública de apresentação do projeto (não exige login).
    path: 'sobre',
    title: 'Sobre o projeto',
    loadComponent: () => import('./features/sobre/sobre-page').then((m) => m.SobrePage),
  },
  {
    path: '',
    canActivate: [autenticadoGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Início',
        loadComponent: () => import('./features/inicio/inicio-page').then((m) => m.InicioPage),
      },
      {
        path: 'entregas/nova',
        title: 'Registrar Entrega de Cesta',
        loadComponent: () => import('./features/entregas/registrar-entrega-page').then((m) => m.RegistrarEntregaPage),
      },
      {
        path: 'entregas/resultado',
        title: 'Resultado da Entrega',
        loadComponent: () => import('./features/entregas/resultado-entrega-page').then((m) => m.ResultadoEntregaPage),
      },
      {
        path: 'familias',
        title: 'Famílias Cadastradas',
        loadComponent: () => import('./features/familias/familias-page').then((m) => m.FamiliasPage),
      },
      {
        path: 'familias/nova',
        title: 'Cadastrar Nova Família',
        loadComponent: () => import('./features/familias/cadastrar-familia-page').then((m) => m.CadastrarFamiliaPage),
      },
      {
        path: 'estoque',
        title: 'Estoque e Validades (FEFO)',
        loadComponent: () => import('./features/estoque/estoque-page').then((m) => m.EstoquePage),
      },
      {
        path: 'estoque/novo-lote',
        title: 'Cadastrar Novo Lote',
        loadComponent: () => import('./features/estoque/novo-lote-page').then((m) => m.NovoLotePage),
      },
      {
        path: 'escala',
        title: 'Escala de Voluntários',
        loadComponent: () => import('./features/escala/escala-page').then((m) => m.EscalaPage),
      },
      {
        path: 'escala/novo-turno',
        title: 'Novo Turno',
        canActivate: [coordenadoraGuard],
        loadComponent: () => import('./features/escala/novo-turno-page').then((m) => m.NovoTurnoPage),
      },
      {
        path: 'voluntarios',
        title: 'Voluntários',
        canActivate: [coordenadoraGuard],
        loadComponent: () => import('./features/voluntarios/voluntarios-page').then((m) => m.VoluntariosPage),
      },
    ],
  },
  {
    path: '**',
    title: 'Página não encontrada',
    loadComponent: () => import('./features/erros/nao-encontrada-page').then((m) => m.NaoEncontradaPage),
  },
];
