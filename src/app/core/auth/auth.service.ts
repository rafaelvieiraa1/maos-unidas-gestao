import { Injectable, computed, inject, signal } from '@angular/core';
import { CONFIGURACAO_APP } from '../config/app-config';
import { ClienteSupabaseService, CHAVE_ARMAZENAMENTO_AUTH } from '../data/cliente-supabase.service';
import { SessaoRepository, type SessaoLocal } from '../data/repositorios/sessao.repository';
import { USUARIOS_DEMONSTRACAO } from '../data/seed/dados-demonstracao';
import { ConectividadeService } from '../data/sync/conectividade.service';
import { MotorSincronizacaoService } from '../data/sync/motor-sincronizacao.service';
import { ErroNegocio } from '../errors/erro-negocio';
import { ehErroDeRede, mensagemAmigavel } from '../errors/mensagens-erro';
import type { PerfilAcesso, Voluntario } from '../models';
import { sha256Hex } from '../utils/cpf';
import { diasEntre, hojeIso, paraDataIso } from '../utils/datas';
import { LimitadorTentativas } from './limitador-tentativas';

export interface UsuarioLogado {
  id: string;
  nome: string;
  email: string;
  perfil: PerfilAcesso;
}

export const REGEX_SENHA_FORTE = /^(?=.*[A-Za-zÀ-ÿ])(?=.*\d).{8,72}$/;

/**
 * Autenticação obrigatória (RNF01).
 * - Modo nuvem: Supabase Auth (senha com bcrypt no servidor, JWT curto + refresh token).
 * - Modo demonstração: contas fictícias verificadas localmente.
 * Depois do primeiro acesso online, o app abre sem internet por até N dias.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly config = inject(CONFIGURACAO_APP);
  private readonly supabase = inject(ClienteSupabaseService);
  private readonly sessoes = inject(SessaoRepository);
  private readonly motor = inject(MotorSincronizacaoService);
  private readonly conectividade = inject(ConectividadeService);
  private readonly limitador = new LimitadorTentativas();

  readonly usuario = signal<UsuarioLogado | null>(null);
  readonly ehCoordenadora = computed(() => this.usuario()?.perfil === 'coordenadora');
  readonly modoDemonstracao = this.config.modo === 'demonstracao';

  private inicializacao: Promise<void> | null = null;

  /** Restaura a sessão (idempotente — chamado pelos guards de rota). */
  inicializar(): Promise<void> {
    this.inicializacao ??= this.restaurarSessao().catch(() => undefined);
    return this.inicializacao;
  }

  segundosBloqueioLogin(): number {
    return this.limitador.segundosRestantes();
  }

  private async restaurarSessao(): Promise<void> {
    const local = await this.sessoes.obter();
    if (!local) return;

    if (this.modoDemonstracao) {
      await this.sessoes.semearDemonstracao();
      await this.ativar(local);
      return;
    }

    const dentroDoPrazoOffline = diasEntre(paraDataIso(new Date(local.validadoEm)), hojeIso()) <= this.config.diasMaximosOffline;
    try {
      const sb = await this.supabase.obter();
      const { data, error } = await sb.auth.getSession();
      if (data.session?.user.id === local.id) {
        await this.ativar({ ...local, validadoEm: new Date().toISOString() });
        return;
      }
      // Sem sessão válida: só segue offline se a falha foi de rede e dentro do prazo.
      const semRede = !this.conectividade.online() || (error && ehErroDeRede(error));
      if (semRede && dentroDoPrazoOffline) await this.ativar(local, false);
    } catch (erro) {
      if (ehErroDeRede(erro) && dentroDoPrazoOffline) await this.ativar(local, false);
    }
  }

  private async ativar(sessao: SessaoLocal, revalidada = true): Promise<void> {
    if (revalidada) {
      await this.sessoes.salvar(sessao, {
        id: sessao.id,
        nome_completo: sessao.nome,
        perfil_acesso: sessao.perfil,
        ativo: true,
        sincronizado: true,
      });
    }
    this.usuario.set({ id: sessao.id, nome: sessao.nome, email: sessao.email, perfil: sessao.perfil });
    await this.motor.iniciar({ id: sessao.id, perfil: sessao.perfil });
  }

  async entrar(emailInformado: string, senha: string): Promise<void> {
    const email = emailInformado.trim().toLowerCase();
    const bloqueio = this.limitador.segundosRestantes();
    if (bloqueio > 0) {
      throw new ErroNegocio('login_bloqueado', `Muitas tentativas. Aguarde ${bloqueio} segundos e tente de novo.`);
    }
    const sessao = this.modoDemonstracao
      ? await this.entrarDemonstracao(email, senha)
      : await this.entrarNuvem(email, senha);
    this.limitador.registrarSucesso();
    this.inicializacao = Promise.resolve();
    await this.ativar(sessao);
  }

  private async entrarDemonstracao(email: string, senha: string): Promise<SessaoLocal> {
    const conta = USUARIOS_DEMONSTRACAO.find((u) => u.email === email);
    if (!conta || (await sha256Hex(senha)) !== conta.senhaSha256) {
      this.limitador.registrarFalha();
      throw new ErroNegocio('credenciais_invalidas', 'E-mail ou senha incorretos.');
    }
    await this.sessoes.semearDemonstracao();
    return { id: conta.id, nome: conta.nome, email: conta.email, perfil: conta.perfil, validadoEm: new Date().toISOString() };
  }

  private async entrarNuvem(email: string, senha: string): Promise<SessaoLocal> {
    if (!this.conectividade.online()) {
      throw new ErroNegocio('sem_internet', 'Sem internet. O primeiro acesso neste aparelho precisa de conexão.');
    }
    const sb = await this.supabase.obter();
    const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
    if (error || !data.user) {
      if (!error || !ehErroDeRede(error)) this.limitador.registrarFalha();
      throw new ErroNegocio('falha_login', mensagemAmigavel(error ?? 'invalid login credentials'));
    }

    const { data: perfil, error: erroPerfil } = await sb
      .from('voluntarios')
      .select('id, nome_completo, perfil_acesso, ativo')
      .eq('id', data.user.id)
      .maybeSingle<Omit<Voluntario, 'sincronizado'>>();
    if (erroPerfil || !perfil || !perfil.ativo) {
      await sb.auth.signOut({ scope: 'local' });
      throw new ErroNegocio(
        'acesso_nao_liberado',
        erroPerfil ? mensagemAmigavel(erroPerfil) : 'Seu acesso ainda não foi liberado pela coordenação.',
      );
    }

    // Evita misturar registros pendentes de outra pessoa neste aparelho.
    const anterior = await this.sessoes.obter();
    if (anterior && anterior.id !== perfil.id) {
      const pendentes = await this.sessoes.contarPendentes();
      if (pendentes > 0) {
        await sb.auth.signOut({ scope: 'local' });
        throw new ErroNegocio(
          'pendencias_outro_usuario',
          `Há ${pendentes} registro(s) de ${anterior.nome} ainda não enviados neste aparelho. ` +
            `Peça para ${anterior.nome} entrar e sincronizar antes de trocar de usuário.`,
        );
      }
    }

    return {
      id: perfil.id,
      nome: perfil.nome_completo,
      email,
      perfil: perfil.perfil_acesso,
      validadoEm: new Date().toISOString(),
    };
  }

  /** Quantos registros seriam perdidos ao sair agora. */
  contarPendentes(): Promise<number> {
    return this.sessoes.contarPendentes();
  }

  /**
   * Sair: invalida a sessão no servidor (refresh token revogado) e limpa os dados
   * sensíveis do aparelho (IndexedDB, sessão local e armazenamento do navegador).
   */
  async sair(): Promise<void> {
    this.motor.parar();
    if (!this.modoDemonstracao) {
      try {
        const sb = await this.supabase.obter();
        await sb.auth.signOut({ scope: 'local' });
      } catch {
        // Sem internet: o token local é descartado abaixo e expira sozinho no servidor.
      }
      localStorage.removeItem(CHAVE_ARMAZENAMENTO_AUTH);
    }
    await this.sessoes.limparTudo();
    sessionStorage.clear();
    this.usuario.set(null);
    this.inicializacao = Promise.resolve();
  }
}
