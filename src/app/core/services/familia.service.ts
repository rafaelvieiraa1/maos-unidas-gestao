import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../auth/auth.service';
import { FamiliaRepository } from '../data/repositorios/familia.repository';
import { ErroNegocio } from '../errors/erro-negocio';
import type { Familia, NovaFamilia, StatusFamilia } from '../models';
import { gerarHashCpf, mascararCpf, somenteDigitos, validarCpf } from '../utils/cpf';
import { contemHtml, formatarTelefone, limparTexto, normalizarBusca } from '../utils/texto';
import { gerarUuid } from '../utils/uuid';
import { MAXIMO_MORADORES, TAMANHO_BAIRRO, TAMANHO_NOME, buscarFamilias } from './familia.regras';

/** Cadastro único de famílias (RF01) — sem duplicidade de CPF, funcionando offline. */
@Injectable({ providedIn: 'root' })
export class FamiliaService {
  private readonly repo = inject(FamiliaRepository);
  private readonly auth = inject(AuthService);

  readonly familias = toSignal(this.repo.observarTodas(), { initialValue: [] as Familia[] });

  buscar(termo: string): Familia[] {
    return buscarFamilias(this.familias(), termo);
  }

  porId(id: string): Promise<Familia | undefined> {
    return this.repo.porId(id);
  }

  async cadastrar(dados: NovaFamilia): Promise<Familia> {
    const nome = limparTexto(dados.nome_responsavel);
    const bairro = limparTexto(dados.bairro_referencia);
    const telefone = somenteDigitos(dados.telefone_contato);
    const cpf = somenteDigitos(dados.cpf);

    if (contemHtml(nome) || contemHtml(bairro)) {
      throw new ErroNegocio('texto_invalido', 'Os campos não podem conter os sinais < ou >.');
    }
    if (nome.length < TAMANHO_NOME.minimo || nome.length > TAMANHO_NOME.maximo) {
      throw new ErroNegocio('nome_invalido', 'Informe o nome completo do responsável.');
    }
    if (!validarCpf(cpf)) throw new ErroNegocio('cpf_invalido', 'CPF inválido. Confira os números.');
    if (telefone && (telefone.length < 10 || telefone.length > 11)) {
      throw new ErroNegocio('telefone_invalido', 'Telefone inválido. Use DDD + número.');
    }
    if (bairro.length < TAMANHO_BAIRRO.minimo || bairro.length > TAMANHO_BAIRRO.maximo) {
      throw new ErroNegocio('bairro_invalido', 'Informe o bairro de referência.');
    }
    if (!Number.isInteger(dados.qtd_moradores) || dados.qtd_moradores < 1 || dados.qtd_moradores > MAXIMO_MORADORES) {
      throw new ErroNegocio('moradores_invalido', `A quantidade de moradores deve ser de 1 a ${MAXIMO_MORADORES}.`);
    }

    const hash = await gerarHashCpf(cpf);
    const existente = await this.repo.porHashCpf(hash);
    if (existente) {
      throw new ErroNegocio(
        'cpf_duplicado',
        `Este CPF já está cadastrado para ${existente.nome_responsavel}. Busque a família pelo nome.`,
      );
    }

    const agora = new Date().toISOString();
    const familia: Familia = {
      id: gerarUuid(),
      nome_responsavel: nome,
      nome_busca: normalizarBusca(nome),
      documento_cpf: mascararCpf(cpf),
      documento_cpf_hash: hash,
      telefone_contato: telefone ? formatarTelefone(telefone) : null,
      bairro_referencia: bairro,
      qtd_moradores: dados.qtd_moradores,
      status: 'ativo',
      criado_em: agora,
      atualizado_em: agora,
      sincronizado: false,
      conflito: null,
    };

    try {
      await this.repo.inserir(familia);
    } catch (erro) {
      if ((erro as { name?: string })?.name === 'ConstraintError') {
        throw new ErroNegocio('cpf_duplicado', 'Este CPF já está cadastrado.');
      }
      throw erro;
    }
    return familia;
  }

  /** Ativar/inativar família — exclusivo da coordenação. */
  async alterarStatus(id: string, status: StatusFamilia): Promise<void> {
    if (!this.auth.ehCoordenadora()) {
      throw new ErroNegocio('sem_permissao', 'Apenas a coordenação pode ativar ou inativar famílias.');
    }
    const familia = await this.repo.porId(id);
    if (!familia) throw new ErroNegocio('familia_inexistente', 'Família não encontrada.');
    if (familia.status === status) return;
    await this.repo.atualizarStatus(id, status, new Date().toISOString());
  }
}
