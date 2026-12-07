import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router, TitleStrategy } from '@angular/router';
import { vi } from 'vitest';
import { USUARIO_VOLUNTARIO, configurarAmbiente } from '../../../testing/ambiente-teste';
import { VoluntarioRemotoRepository } from '../data/repositorios/voluntario-remoto.repository';
import { ConectividadeService } from '../data/sync/conectividade.service';
import { ehErroNegocio } from '../errors/erro-negocio';
import { mensagemAmigavel } from '../errors/mensagens-erro';
import { TratadorErrosGlobal } from '../errors/tratador-erros-global';
import { AvisosService } from '../ui/avisos.service';
import { EstrategiaTitulo } from '../ui/estrategia-titulo';
import { VoluntarioService, type NovoVoluntario } from './voluntario.service';

const NOVO: NovoVoluntario = {
  nome_completo: '  Joana   Ferreira ',
  email: ' Joana@MaosUnidas.example ',
  senha_provisoria: 'Provisoria2026',
  perfil_acesso: 'voluntario',
};

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (e) {
    return ehErroNegocio(e) ? e.codigo : String(e);
  }
  return 'sem_erro';
}

describe('VoluntarioService — cadastro pela coordenação', () => {
  it('Modo Demonstração: entra só na escala local, sem conta de acesso', async () => {
    const { db } = configurarAmbiente();
    const servico = TestBed.inject(VoluntarioService);
    expect(servico.criaContaDeAcesso).toBe(false);

    const voluntario = await servico.cadastrar(NOVO);
    expect(voluntario).toMatchObject({
      nome_completo: 'Joana Ferreira',
      ativo: true,
      sincronizado: false,
    });
    expect(await db.voluntarios.get(voluntario.id)).toBeDefined();
  });

  it('recusa voluntário, nome inválido e perfil inválido', async () => {
    configurarAmbiente(USUARIO_VOLUNTARIO);
    expect(await codigoDoErro(TestBed.inject(VoluntarioService).cadastrar(NOVO))).toBe(
      'sem_permissao',
    );

    TestBed.resetTestingModule();
    configurarAmbiente();
    const servico = TestBed.inject(VoluntarioService);
    expect(await codigoDoErro(servico.cadastrar({ ...NOVO, nome_completo: 'Jo' }))).toBe(
      'nome_invalido',
    );
    expect(await codigoDoErro(servico.cadastrar({ ...NOVO, nome_completo: '<b>Joana</b>' }))).toBe(
      'nome_invalido',
    );
    expect(
      await codigoDoErro(
        servico.cadastrar({ ...NOVO, perfil_acesso: 'admin' as NovoVoluntario['perfil_acesso'] }),
      ),
    ).toBe('perfil_invalido');
  });

  describe('modo nuvem (Edge Function)', () => {
    function montar(convidar: (d: unknown) => Promise<string>, online = true) {
      const { db } = configurarAmbiente();
      const remoto = { disponivel: true, convidar: vi.fn(convidar) };
      TestBed.overrideProvider(VoluntarioRemotoRepository, { useValue: remoto });
      TestBed.overrideProvider(ConectividadeService, { useValue: { online: signal(online) } });
      return { db, remoto, servico: TestBed.inject(VoluntarioService) };
    }

    it('cria a conta na nuvem com e-mail normalizado e salva com o id do servidor', async () => {
      const { servico, remoto, db } = montar(async () => 'id-servidor');
      const voluntario = await servico.cadastrar(NOVO);
      expect(remoto.convidar).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'joana@maosunidas.example',
          nome_completo: 'Joana Ferreira',
        }),
      );
      expect(voluntario).toMatchObject({ id: 'id-servidor', sincronizado: true });
      expect(await db.voluntarios.get('id-servidor')).toBeDefined();
    });

    it('valida e-mail, senha provisória e conexão antes de chamar o servidor', async () => {
      const { servico, remoto } = montar(async () => 'x');
      expect(await codigoDoErro(servico.cadastrar({ ...NOVO, email: 'sem-arroba' }))).toBe(
        'email_invalido',
      );
      expect(await codigoDoErro(servico.cadastrar({ ...NOVO, senha_provisoria: 'curta' }))).toBe(
        'senha_fraca',
      );
      expect(remoto.convidar).not.toHaveBeenCalled();

      TestBed.resetTestingModule();
      const offline = montar(async () => 'x', false);
      expect(await codigoDoErro(offline.servico.cadastrar(NOVO))).toBe('sem_internet');
    });

    it('traduz falhas do servidor e de rede em mensagens amigáveis', async () => {
      const comMensagem = montar(async () => {
        throw Object.assign(new Error('409'), { mensagemServidor: 'E-mail já cadastrado.' });
      });
      await expect(comMensagem.servico.cadastrar(NOVO)).rejects.toMatchObject({
        mensagemUsuario: 'E-mail já cadastrado.',
      });

      TestBed.resetTestingModule();
      const semRede = montar(async () => {
        throw new TypeError('Failed to fetch');
      });
      await expect(semRede.servico.cadastrar(NOVO)).rejects.toMatchObject({
        mensagemUsuario: mensagemAmigavel(new TypeError('Failed to fetch')),
      });

      TestBed.resetTestingModule();
      const generico = montar(async () => {
        throw new Error('500');
      });
      await expect(generico.servico.cadastrar(NOVO)).rejects.toMatchObject({
        mensagemUsuario: 'Não foi possível criar a conta agora.',
      });
    });
  });
});

describe('TratadorErrosGlobal (OWASP A05)', () => {
  it('mostra mensagem amigável, inclusive para promessas rejeitadas', () => {
    TestBed.configureTestingModule({ providers: [TratadorErrosGlobal] });
    const console = vi.spyOn(globalThis.console, 'error').mockImplementation(() => undefined);
    const tratador = TestBed.inject(TratadorErrosGlobal);
    const avisos = TestBed.inject(AvisosService);

    tratador.handleError({
      rejection: new Error('duplicate key value violates unique constraint'),
    });
    expect(avisos.avisos().at(-1)).toMatchObject({
      tipo: 'erro',
      mensagem: 'Este registro já existe.',
    });

    tratador.handleError(new Error('select * from familias'));
    expect(avisos.avisos().at(-1)?.mensagem).toBe('Algo deu errado. Tente novamente em instantes.');
    console.mockRestore();
  });
});

describe('mensagemAmigavel — sem detalhes técnicos para o usuário', () => {
  it.each([
    [
      'QuotaExceededError',
      'Pouco espaço livre no celular. Libere espaço para continuar salvando registros.',
    ],
    [
      'CRYPTO_INDISPONIVEL',
      'Abra o aplicativo pelo endereço seguro (https) para cadastrar com segurança.',
    ],
    ['Email not confirmed', 'Este e-mail ainda não foi confirmado. Fale com a coordenação.'],
    [
      '429 Too Many Requests',
      'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.',
    ],
    ['JWT expired', 'Sua sessão expirou. Entre novamente para continuar sincronizando.'],
    ['new row violates row-level security policy', 'Você não tem permissão para esta ação.'],
    [
      'ChunkLoadError',
      'Não foi possível abrir esta tela sem internet. Conecte-se uma vez para baixar o aplicativo completo.',
    ],
    ['Invalid login credentials', 'E-mail ou senha incorretos.'],
  ])('"%s"', (erro, esperado) => {
    expect(mensagemAmigavel(new Error(erro))).toBe(esperado);
  });

  it('valores vazios usam a mensagem padrão', () => {
    expect(mensagemAmigavel(null)).toBe('Algo deu errado. Tente novamente em instantes.');
    expect(mensagemAmigavel({})).toBe('Algo deu errado. Tente novamente em instantes.');
  });
});

describe('EstrategiaTitulo (título anunciado pelo leitor de tela)', () => {
  it('compõe "<tela> | Mãos Unidas Gestão" e usa só o nome do app sem título', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'entregas', title: 'Registrar Entrega de Cesta', children: [] },
          { path: 'sem-titulo', children: [] },
        ]),
        { provide: EstrategiaTitulo, useClass: EstrategiaTitulo },
        { provide: TitleStrategy, useExisting: EstrategiaTitulo },
      ],
    });
    const router = TestBed.inject(Router);
    const title = TestBed.inject(Title);

    await router.navigateByUrl('/entregas');
    expect(title.getTitle()).toBe('Registrar Entrega de Cesta | Mãos Unidas Gestão');
    await router.navigateByUrl('/sem-titulo');
    expect(title.getTitle()).toBe('Mãos Unidas Gestão');
  });
});
