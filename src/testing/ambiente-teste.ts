import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AuthService, type UsuarioLogado } from '../app/core/auth/auth.service';
import { BANCO_LOCAL, BancoLocal } from '../app/core/data/banco-local';
import { CONFIGURACAO_APP, criarConfiguracao } from '../app/core/config/app-config';

let contador = 0;

export const USUARIO_COORDENADORA: UsuarioLogado = {
  id: '6f1c2a8e-4b7d-4c1e-9a2f-0d3b5e7a9c11',
  nome: 'Ana Paula Silva',
  email: 'ana.paula@maosunidas.example',
  perfil: 'coordenadora',
};

export const USUARIO_VOLUNTARIO: UsuarioLogado = {
  id: '2b8d4f60-1a3c-4e5f-8b7a-9c0d1e2f3a42',
  nome: 'Carlos Eduardo',
  email: 'carlos.eduardo@maosunidas.example',
  perfil: 'voluntario',
};

/** AuthService falso: só o necessário para as regras de negócio. */
export function criarAuthFalso(usuario: UsuarioLogado | null = USUARIO_COORDENADORA) {
  const atual = signal<UsuarioLogado | null>(usuario);
  return {
    usuario: atual,
    ehCoordenadora: () => atual()?.perfil === 'coordenadora',
    modoDemonstracao: true,
  };
}

/**
 * Configura o TestBed com um IndexedDB em memória exclusivo para o teste
 * (fake-indexeddb) e o modo demonstração (sem nuvem).
 */
export function configurarAmbiente(usuario: UsuarioLogado | null = USUARIO_COORDENADORA) {
  const db = new BancoLocal(`teste-${Date.now()}-${++contador}`);
  const auth = criarAuthFalso(usuario);
  TestBed.configureTestingModule({
    providers: [
      { provide: BANCO_LOCAL, useValue: db },
      { provide: AuthService, useValue: auth },
      { provide: CONFIGURACAO_APP, useValue: criarConfiguracao({ supabaseUrl: '', supabaseAnonKey: '' }) },
    ],
  });
  return { db, auth };
}

/** Aguarda as consultas reativas (liveQuery) propagarem para os signals. */
export async function aguardarReatividade(ms = 30): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
  TestBed.tick();
}
