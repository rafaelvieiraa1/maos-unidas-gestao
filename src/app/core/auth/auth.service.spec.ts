import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SupabaseFalso } from '../../../testing/supabase-falso';
import { CONFIGURACAO_APP, criarConfiguracao } from '../config/app-config';
import { BANCO_LOCAL, BancoLocal } from '../data/banco-local';
import { CHAVE_ARMAZENAMENTO_AUTH, ClienteSupabaseService } from '../data/cliente-supabase.service';
import { SessaoRepository, type SessaoLocal } from '../data/repositorios/sessao.repository';
import {
  CREDENCIAIS_DEMONSTRACAO,
  ID_ANA_PAULA,
  ID_CARLOS_EDUARDO,
} from '../data/seed/dados-demonstracao';
import { ConectividadeService } from '../data/sync/conectividade.service';
import { MotorSincronizacaoService } from '../data/sync/motor-sincronizacao.service';
import { ehErroNegocio } from '../errors/erro-negocio';
import { adicionarDias, hojeIso } from '../utils/datas';
import { AuthService, REGEX_SENHA_FORTE } from './auth.service';

let contador = 0;

interface Opcoes {
  nuvem?: boolean;
  online?: boolean;
}

function montar({ nuvem = true, online = true }: Opcoes = {}) {
  const db = new BancoLocal(`auth-${Date.now()}-${++contador}`);
  const sb = new SupabaseFalso();
  const motor = { iniciar: vi.fn(async () => undefined), parar: vi.fn() };
  const conectividade = { online: signal(online) };
  TestBed.configureTestingModule({
    providers: [
      { provide: BANCO_LOCAL, useValue: db },
      {
        provide: CONFIGURACAO_APP,
        useValue: nuvem
          ? criarConfiguracao({
              supabaseUrl: 'https://exemplo.supabase.co',
              supabaseAnonKey: 'chave-publica-teste',
            })
          : criarConfiguracao({ supabaseUrl: '', supabaseAnonKey: '' }),
      },
      { provide: ClienteSupabaseService, useValue: { habilitado: nuvem, obter: async () => sb } },
      { provide: MotorSincronizacaoService, useValue: motor },
      { provide: ConectividadeService, useValue: conectividade },
    ],
  });
  return {
    db,
    sb,
    motor,
    conectividade,
    auth: TestBed.inject(AuthService),
    sessoes: TestBed.inject(SessaoRepository),
  };
}

const ANA = { email: 'ana.paula@maosunidas.example', senha: 'MaosUnidas2026', id: ID_ANA_PAULA };

function sessaoLocal(validadoEm = new Date().toISOString(), id = ID_ANA_PAULA): SessaoLocal {
  return { id, nome: 'Ana Paula Silva', email: ANA.email, perfil: 'coordenadora', validadoEm };
}

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (e) {
    return ehErroNegocio(e) ? e.codigo : String(e);
  }
  return 'sem_erro';
}

beforeEach(() => localStorage.clear());

describe('AuthService — Modo Demonstração', () => {
  it('entra com as contas fictícias e recusa senha errada', async () => {
    const { auth, motor, sessoes } = montar({ nuvem: false });
    expect(auth.modoDemonstracao).toBe(true);
    expect(
      await codigoDoErro(auth.entrar(CREDENCIAIS_DEMONSTRACAO.voluntario.email, 'errada123')),
    ).toBe('credenciais_invalidas');

    await auth.entrar(
      ` ${CREDENCIAIS_DEMONSTRACAO.voluntario.email.toUpperCase()} `,
      'Voluntario2026',
    );
    expect(auth.usuario()?.id).toBe(ID_CARLOS_EDUARDO);
    expect(auth.ehCoordenadora()).toBe(false);
    expect(motor.iniciar).toHaveBeenCalledWith({ id: ID_CARLOS_EDUARDO, perfil: 'voluntario' });
    expect((await sessoes.obter())?.email).toBe(CREDENCIAIS_DEMONSTRACAO.voluntario.email);
  });

  it('restaura a sessão salva ao reabrir o app', async () => {
    const { auth, sessoes } = montar({ nuvem: false });
    await sessoes.salvar(sessaoLocal(), {
      id: ID_ANA_PAULA,
      nome_completo: 'Ana Paula Silva',
      perfil_acesso: 'coordenadora',
      ativo: true,
      sincronizado: true,
    });
    await auth.inicializar();
    await auth.inicializar(); // idempotente
    expect(auth.usuario()?.nome).toBe('Ana Paula Silva');
    expect(auth.ehCoordenadora()).toBe(true);
  });

  it('sem sessão salva continua deslogado', async () => {
    const { auth } = montar({ nuvem: false });
    await auth.inicializar();
    expect(auth.usuario()).toBeNull();
  });

  it('bloqueia novas tentativas após 5 falhas seguidas (força bruta)', async () => {
    const { auth } = montar({ nuvem: false });
    for (let i = 0; i < 5; i++) await codigoDoErro(auth.entrar(ANA.email, 'errada123'));
    expect(auth.segundosBloqueioLogin()).toBeGreaterThan(0);
    expect(await codigoDoErro(auth.entrar(ANA.email, ANA.senha))).toBe('login_bloqueado');
  });

  it('sair limpa os dados do aparelho', async () => {
    const { auth, db, motor } = montar({ nuvem: false });
    await auth.entrar(ANA.email, ANA.senha);
    expect(await db.familias.count()).toBeGreaterThan(0);
    sessionStorage.setItem('qualquer', '1');

    await auth.sair();
    expect(motor.parar).toHaveBeenCalled();
    expect(auth.usuario()).toBeNull();
    expect(await db.familias.count()).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe('AuthService — modo nuvem (Supabase Auth)', () => {
  function liberarAna(sb: SupabaseFalso, ativo = true) {
    sb.contas.push(ANA);
    sb.inserir('voluntarios', {
      id: ANA.id,
      nome_completo: 'Ana Paula Silva',
      perfil_acesso: 'coordenadora',
      ativo,
    });
  }

  it('entra, carrega o perfil da tabela voluntarios e salva a sessão local', async () => {
    const { auth, sb, sessoes } = montar();
    liberarAna(sb);
    await auth.entrar(ANA.email, ANA.senha);
    expect(auth.usuario()).toEqual({
      id: ANA.id,
      nome: 'Ana Paula Silva',
      email: ANA.email,
      perfil: 'coordenadora',
    });
    expect((await sessoes.obter())?.id).toBe(ANA.id);
  });

  it('senha errada não entra e conta como tentativa', async () => {
    const { auth, sb } = montar();
    liberarAna(sb);
    expect(await codigoDoErro(auth.entrar(ANA.email, 'errada123'))).toBe('falha_login');
    expect(auth.usuario()).toBeNull();
  });

  it('o primeiro acesso exige internet', async () => {
    const { auth, sb } = montar({ online: false });
    liberarAna(sb);
    expect(await codigoDoErro(auth.entrar(ANA.email, ANA.senha))).toBe('sem_internet');
  });

  it('conta sem perfil liberado (inativa) é desconectada', async () => {
    const { auth, sb } = montar();
    liberarAna(sb, false);
    expect(await codigoDoErro(auth.entrar(ANA.email, ANA.senha))).toBe('acesso_nao_liberado');
    expect(sb.saidas).toBe(1);
  });

  it('erro ao ler o perfil também impede o acesso', async () => {
    const { auth, sb } = montar();
    liberarAna(sb);
    sb.falhar((tabela, op) =>
      tabela === 'voluntarios' && op === 'select' ? { message: 'permission denied' } : null,
    );
    expect(await codigoDoErro(auth.entrar(ANA.email, ANA.senha))).toBe('acesso_nao_liberado');
  });

  it('não troca de usuário enquanto houver registros pendentes de outra pessoa', async () => {
    const { auth, sb, sessoes, db } = montar();
    liberarAna(sb);
    await sessoes.salvar(sessaoLocal(undefined, ID_CARLOS_EDUARDO), {
      id: ID_CARLOS_EDUARDO,
      nome_completo: 'Carlos Eduardo',
      perfil_acesso: 'voluntario',
      ativo: true,
      sincronizado: true,
    });
    await db.entregas_cestas.add({
      id: 'e-pendente',
      familia_id: 'f1',
      voluntario_id: ID_CARLOS_EDUARDO,
      data_entrega: new Date().toISOString(),
      mes_referencia: hojeIso().slice(0, 7),
      observacao: null,
      sincronizado: false,
    });

    expect(await auth.contarPendentes()).toBe(1);
    expect(await codigoDoErro(auth.entrar(ANA.email, ANA.senha))).toBe('pendencias_outro_usuario');
    expect(sb.saidas).toBe(1);
  });

  it('restaura a sessão quando o token do Supabase ainda é válido', async () => {
    const { auth, sb, sessoes } = montar();
    await sessoes.salvar(sessaoLocal('2026-01-01T00:00:00Z'), {
      id: ANA.id,
      nome_completo: 'Ana Paula Silva',
      perfil_acesso: 'coordenadora',
      ativo: true,
      sincronizado: true,
    });
    sb.sessao = { user: { id: ANA.id } };
    await auth.inicializar();
    expect(auth.usuario()?.id).toBe(ANA.id);
    expect((await sessoes.obter())?.validadoEm).not.toBe('2026-01-01T00:00:00Z');
  });

  it('sem internet abre com a sessão local dentro do prazo de 14 dias', async () => {
    const { auth, sessoes } = montar({ online: false });
    await sessoes.salvar(sessaoLocal(), {
      id: ANA.id,
      nome_completo: 'Ana Paula Silva',
      perfil_acesso: 'coordenadora',
      ativo: true,
      sincronizado: true,
    });
    await auth.inicializar();
    expect(auth.usuario()?.id).toBe(ANA.id);
  });

  it('queda de rede ao validar também usa a sessão local dentro do prazo', async () => {
    const { auth, sb, sessoes } = montar();
    await sessoes.salvar(sessaoLocal(), {
      id: ANA.id,
      nome_completo: 'Ana Paula Silva',
      perfil_acesso: 'coordenadora',
      ativo: true,
      sincronizado: true,
    });
    sb.excecaoSessao = new TypeError('Failed to fetch');
    await auth.inicializar();
    expect(auth.usuario()?.id).toBe(ANA.id);
  });

  it('fora do prazo offline ou com sessão revogada online, exige novo login', async () => {
    const antiga = new Date(`${adicionarDias(hojeIso(), -30)}T12:00:00`).toISOString();
    const offline = montar({ online: false });
    await offline.sessoes.salvar(sessaoLocal(antiga), {
      id: ANA.id,
      nome_completo: 'Ana Paula Silva',
      perfil_acesso: 'coordenadora',
      ativo: true,
      sincronizado: true,
    });
    await offline.auth.inicializar();
    expect(offline.auth.usuario()).toBeNull();

    TestBed.resetTestingModule();
    const revogada = montar();
    await revogada.sessoes.salvar(sessaoLocal(), {
      id: ANA.id,
      nome_completo: 'Ana Paula Silva',
      perfil_acesso: 'coordenadora',
      ativo: true,
      sincronizado: true,
    });
    await revogada.auth.inicializar();
    expect(revogada.auth.usuario()).toBeNull();
  });

  it('sair encerra a sessão no Supabase e apaga o token do navegador', async () => {
    const { auth, sb } = montar();
    liberarAna(sb);
    await auth.entrar(ANA.email, ANA.senha);
    localStorage.setItem(CHAVE_ARMAZENAMENTO_AUTH, 'token');

    await auth.sair();
    expect(sb.saidas).toBe(1);
    expect(localStorage.getItem(CHAVE_ARMAZENAMENTO_AUTH)).toBeNull();
    expect(auth.usuario()).toBeNull();
  });

  it('sair funciona mesmo sem internet', async () => {
    const { auth, sb } = montar();
    sb.auth.signOut = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(auth.sair()).resolves.toBeUndefined();
    expect(auth.usuario()).toBeNull();
  });
});

describe('Política de senha (RNF01)', () => {
  it('exige 8 a 72 caracteres com letras e números', () => {
    expect(REGEX_SENHA_FORTE.test('MaosUnidas2026')).toBe(true);
    expect(REGEX_SENHA_FORTE.test('somenteletras')).toBe(false);
    expect(REGEX_SENHA_FORTE.test('12345678')).toBe(false);
    expect(REGEX_SENHA_FORTE.test('a1'.repeat(37))).toBe(false);
  });
});
