import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CONFIGURACAO_APP, criarConfiguracao } from './config/app-config';
import { ClienteSupabaseService } from './data/cliente-supabase.service';
import { VoluntarioRemotoRepository } from './data/repositorios/voluntario-remoto.repository';
import { ConectividadeService } from './data/sync/conectividade.service';
import { RelogioService } from './services/relogio.service';
import { AvisosService } from './ui/avisos.service';
import { ehUuid, gerarUuid } from './utils/uuid';
import { SupabaseFalso } from '../../testing/supabase-falso';

const CONFIG_NUVEM = criarConfiguracao({
  supabaseUrl: 'https://exemplo.supabase.co',
  supabaseAnonKey: 'chave-publica-teste',
});

describe('Configuração do app', () => {
  it('sem variáveis de ambiente roda em Modo Demonstração; com elas, em modo nuvem', () => {
    expect(criarConfiguracao({ supabaseUrl: '', supabaseAnonKey: '' }).modo).toBe('demonstracao');
    expect(CONFIG_NUVEM.modo).toBe('nuvem');
    expect(CONFIG_NUVEM.diasMaximosOffline).toBe(14);
  });
});

describe('ClienteSupabaseService', () => {
  it('no Modo Demonstração recusa acesso à nuvem', async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CONFIGURACAO_APP,
          useValue: criarConfiguracao({ supabaseUrl: '', supabaseAnonKey: '' }),
        },
      ],
    });
    const cliente = TestBed.inject(ClienteSupabaseService);
    expect(cliente.habilitado).toBe(false);
    await expect(cliente.obter()).rejects.toThrow('NUVEM_DESABILITADA');
  });

  it('em modo nuvem cria o cliente uma única vez (carregamento sob demanda)', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: CONFIGURACAO_APP, useValue: CONFIG_NUVEM }],
    });
    const cliente = TestBed.inject(ClienteSupabaseService);
    expect(cliente.habilitado).toBe(true);
    const primeiro = await cliente.obter();
    expect(typeof primeiro.from).toBe('function');
    expect(await cliente.obter()).toBe(primeiro);
  });
});

describe('VoluntarioRemotoRepository (Edge Function convidar-voluntario)', () => {
  function montar(sb: SupabaseFalso) {
    TestBed.configureTestingModule({
      providers: [
        { provide: ClienteSupabaseService, useValue: { habilitado: true, obter: async () => sb } },
      ],
    });
    return TestBed.inject(VoluntarioRemotoRepository);
  }
  const dados = {
    nome_completo: 'Joana Ferreira',
    email: 'joana@maosunidas.example',
    senha_provisoria: 'Provisoria2026',
    perfil_acesso: 'voluntario' as const,
  };

  it('devolve o id da conta criada', async () => {
    const sb = new SupabaseFalso();
    sb.respostaFuncao = { data: { id: 'novo-id' }, error: null };
    const repo = montar(sb);
    expect(repo.disponivel).toBe(true);
    expect(await repo.convidar(dados)).toBe('novo-id');
  });

  it('repassa a mensagem amigável enviada pela função', async () => {
    const sb = new SupabaseFalso();
    sb.respostaFuncao = {
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: new Response('{"erro":"E-mail já cadastrado."}'),
      },
    };
    await expect(montar(sb).convidar(dados)).rejects.toThrow('E-mail já cadastrado.');
  });

  it('usa a mensagem técnica quando a resposta não é JSON, e recusa resposta sem id', async () => {
    const sb = new SupabaseFalso();
    sb.respostaFuncao = {
      data: null,
      error: { message: 'Falha na função', context: new Response('texto') },
    };
    const repo = montar(sb);
    await expect(repo.convidar(dados)).rejects.toThrow('Falha na função');

    sb.respostaFuncao = { data: {}, error: null };
    await expect(repo.convidar(dados)).rejects.toThrow('Resposta inválida do servidor');
  });
});

describe('ConectividadeService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('acompanha os eventos online/offline do navegador', () => {
    const conectividade = TestBed.inject(ConectividadeService);
    const onLine = vi.spyOn(navigator, 'onLine', 'get');

    onLine.mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    expect(conectividade.online()).toBe(false);

    onLine.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    expect(conectividade.online()).toBe(true);
  });
});

describe('AvisosService (toasts anunciados por aria-live)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('empilha no máximo 3 avisos, sem repetir a mesma mensagem, e fecha sozinho', () => {
    const avisos = TestBed.inject(AvisosService);
    avisos.sucesso('Cesta registrada');
    avisos.erro('Falha ao salvar');
    avisos.atencao('Lote vence em 4 dias');
    avisos.info('Sincronizado');
    expect(avisos.avisos().map((a) => a.tipo)).toEqual(['erro', 'atencao', 'info']);

    avisos.info('Sincronizado');
    expect(avisos.avisos().filter((a) => a.mensagem === 'Sincronizado')).toHaveLength(1);

    vi.advanceTimersByTime(5000);
    expect(avisos.avisos().map((a) => a.tipo)).toEqual(['erro', 'atencao']);
    vi.advanceTimersByTime(2000);
    expect(avisos.avisos()).toEqual([]);
  });

  it('aviso com duração 0 só fecha manualmente', () => {
    const avisos = TestBed.inject(AvisosService);
    avisos.mostrar('info', 'Fixo', 0);
    vi.advanceTimersByTime(60_000);
    const [aviso] = avisos.avisos();
    expect(aviso.mensagem).toBe('Fixo');
    avisos.fechar(aviso.id);
    expect(avisos.avisos()).toEqual([]);
  });
});

describe('RelogioService (virada do dia e do mês com o app aberto)', () => {
  it('atualiza hoje e mês de referência quando a data muda', () => {
    const relogio = TestBed.inject(RelogioService);
    relogio.atualizar(new Date(2027, 0, 1, 9));
    expect(relogio.hoje()).toBe('2027-01-01');
    expect(relogio.mesAtual()).toBe('2027-01');
    relogio.atualizar(new Date(2027, 0, 1, 18));
    expect(relogio.hoje()).toBe('2027-01-01');
  });
});

describe('gerarUuid', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('usa crypto.randomUUID quando existe', () => {
    expect(ehUuid(gerarUuid())).toBe(true);
    expect(gerarUuid()).not.toBe(gerarUuid());
  });

  it('monta um UUID v4 válido sem randomUUID (iOS 15.0–15.3)', () => {
    const original = globalThis.crypto;
    vi.stubGlobal('crypto', {
      getRandomValues: (b: Uint8Array<ArrayBuffer>) => original.getRandomValues(b),
    });
    const id = gerarUuid();
    expect(ehUuid(id)).toBe(true);
    expect(id[14]).toBe('4');
  });

  it('ehUuid recusa textos que não são UUID', () => {
    expect(ehUuid('nao-e-uuid')).toBe(false);
  });
});
