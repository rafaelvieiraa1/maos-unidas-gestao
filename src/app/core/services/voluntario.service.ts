import { Injectable, inject } from '@angular/core';
import { AuthService, REGEX_SENHA_FORTE } from '../auth/auth.service';
import { ConectividadeService } from '../data/sync/conectividade.service';
import { EscalaRepository } from '../data/repositorios/escala.repository';
import { VoluntarioRemotoRepository } from '../data/repositorios/voluntario-remoto.repository';
import { ErroNegocio } from '../errors/erro-negocio';
import { ehErroDeRede, mensagemAmigavel } from '../errors/mensagens-erro';
import type { PerfilAcesso, Voluntario } from '../models';
import { contemHtml, limparTexto } from '../utils/texto';
import { gerarUuid } from '../utils/uuid';

export interface NovoVoluntario {
  nome_completo: string;
  email: string;
  senha_provisoria: string;
  perfil_acesso: PerfilAcesso;
}

const REGEX_EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;

/** Cadastro de voluntários pela coordenação. */
@Injectable({ providedIn: 'root' })
export class VoluntarioService {
  private readonly auth = inject(AuthService);
  private readonly remoto = inject(VoluntarioRemotoRepository);
  private readonly escala = inject(EscalaRepository);
  private readonly conectividade = inject(ConectividadeService);

  /** No modo demonstração o voluntário entra só na escala local (sem conta de acesso). */
  readonly criaContaDeAcesso = this.remoto.disponivel;

  async cadastrar(dados: NovoVoluntario): Promise<Voluntario> {
    if (!this.auth.ehCoordenadora()) {
      throw new ErroNegocio('sem_permissao', 'Apenas a coordenação pode cadastrar voluntários.');
    }
    const nome = limparTexto(dados.nome_completo);
    const email = dados.email.trim().toLowerCase();
    if (nome.length < 3 || nome.length > 120 || contemHtml(nome)) {
      throw new ErroNegocio('nome_invalido', 'Informe o nome completo (sem os sinais < ou >).');
    }
    if (dados.perfil_acesso !== 'coordenadora' && dados.perfil_acesso !== 'voluntario') {
      throw new ErroNegocio('perfil_invalido', 'Escolha o perfil de acesso.');
    }

    let id = gerarUuid();
    if (this.criaContaDeAcesso) {
      if (!REGEX_EMAIL.test(email)) throw new ErroNegocio('email_invalido', 'Informe um e-mail válido.');
      if (!REGEX_SENHA_FORTE.test(dados.senha_provisoria)) {
        throw new ErroNegocio('senha_fraca', 'A senha provisória precisa ter 8 ou mais caracteres, com letras e números.');
      }
      if (!this.conectividade.online()) {
        throw new ErroNegocio('sem_internet', 'Cadastrar voluntário exige internet (a conta é criada na nuvem).');
      }
      try {
        id = await this.remoto.convidar({ ...dados, nome_completo: nome, email });
      } catch (erro) {
        const mensagemServidor = (erro as { mensagemServidor?: string }).mensagemServidor;
        throw new ErroNegocio(
          'falha_convite',
          ehErroDeRede(erro) ? mensagemAmigavel(erro) : (mensagemServidor ?? 'Não foi possível criar a conta agora.'),
        );
      }
    }

    const voluntario: Voluntario = {
      id,
      nome_completo: nome,
      perfil_acesso: dados.perfil_acesso,
      ativo: true,
      sincronizado: this.criaContaDeAcesso,
    };
    await this.escala.salvarVoluntario(voluntario);
    return voluntario;
  }
}
