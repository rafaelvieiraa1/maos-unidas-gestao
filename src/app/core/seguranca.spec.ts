import { FormControl } from '@angular/forms';
import { Validadores, mensagemErroCampo } from '../shared/validators/validadores';
import { REGEX_SENHA_FORTE } from './auth/auth.service';
import { caminhoInternoSeguro } from './auth/guards';
import { LimitadorTentativas } from './auth/limitador-tentativas';
import { criarConfiguracao } from './config/app-config';
import { ErroNegocio } from './errors/erro-negocio';
import { ehErroDeRede, mensagemAmigavel } from './errors/mensagens-erro';
import { contemHtml } from './utils/texto';

function armazenamentoMemoria() {
  const dados = new Map<string, string>();
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, v),
    removeItem: (k: string) => void dados.delete(k),
  };
}

describe('Segurança (OWASP)', () => {
  it('A07 — bloqueia login após 5 falhas, com espera crescente', () => {
    let agora = 1_000_000;
    const limitador = new LimitadorTentativas(armazenamentoMemoria(), () => agora);
    for (let i = 0; i < 4; i++) limitador.registrarFalha();
    expect(limitador.segundosRestantes()).toBe(0);
    limitador.registrarFalha(); // 5ª
    expect(limitador.segundosRestantes()).toBe(30);
    agora += 31_000;
    expect(limitador.segundosRestantes()).toBe(0);
    limitador.registrarFalha(); // 6ª → 60 s
    expect(limitador.segundosRestantes()).toBe(60);
    limitador.registrarSucesso();
    expect(limitador.segundosRestantes()).toBe(0);
  });

  it('exige senha com 8+ caracteres, letras e números', () => {
    expect(REGEX_SENHA_FORTE.test('MaosUnidas2026')).toBe(true);
    expect(REGEX_SENHA_FORTE.test('abc12345')).toBe(true);
    expect(REGEX_SENHA_FORTE.test('abcdefgh')).toBe(false);
    expect(REGEX_SENHA_FORTE.test('12345678')).toBe(false);
    expect(REGEX_SENHA_FORTE.test('ab12')).toBe(false);
  });

  it('A01 — só aceita redirecionamento para caminhos internos', () => {
    expect(caminhoInternoSeguro('/estoque')).toBe('/estoque');
    expect(caminhoInternoSeguro('//site-malicioso.com')).toBeNull();
    expect(caminhoInternoSeguro('https://site-malicioso.com')).toBeNull();
    expect(caminhoInternoSeguro('/\\site.com')).toBeNull();
    expect(caminhoInternoSeguro(null)).toBeNull();
  });

  it('A03 — rejeita HTML nos campos de texto', () => {
    expect(contemHtml('<script>alert(1)</script>')).toBe(true);
    expect(contemHtml('Maria <b>')).toBe(true);
    expect(contemHtml('Maria José da Conceição')).toBe(false);
    expect(Validadores.semHtml(new FormControl('<img src=x onerror=alert(1)>'))).toEqual({
      html: true,
    });
    expect(Validadores.semHtml(new FormControl('Feijão Carioca'))).toBeNull();
  });

  it('A05 — converte erros técnicos em mensagens amigáveis sem detalhes internos', () => {
    const tecnico = {
      code: '23505',
      message: 'duplicate key value violates unique constraint "familias_documento_cpf_hash_key"',
    };
    const msg = mensagemAmigavel(tecnico);
    expect(msg).toBe('Este registro já existe.');
    expect(msg).not.toContain('familias');
    expect(mensagemAmigavel(new TypeError('Failed to fetch'))).toContain('Sem conexão');
    expect(
      mensagemAmigavel({
        message: 'new row violates row-level security policy for table "entregas_cestas"',
      }),
    ).toBe('Você não tem permissão para esta ação.');
    expect(mensagemAmigavel(new Error('stack trace qualquer em at Object.<anonymous>'))).toBe(
      'Algo deu errado. Tente novamente em instantes.',
    );
    expect(mensagemAmigavel(new ErroNegocio('x', 'Mensagem de negócio'))).toBe(
      'Mensagem de negócio',
    );
    expect(ehErroDeRede(new TypeError('Failed to fetch'))).toBe(true);
  });

  it('valida campos de formulário com mensagens em português', () => {
    expect(Validadores.cpf(new FormControl('529.982.247-25'))).toBeNull();
    expect(Validadores.cpf(new FormControl('529.982.247-24'))).toEqual({ cpf: true });
    expect(Validadores.telefone(new FormControl('(83) 98765-4321'))).toBeNull();
    expect(Validadores.telefone(new FormControl('8398'))).toEqual({ telefone: true });
    expect(Validadores.inteiro(1, 30)(new FormControl(0))).toEqual({ minimo: { min: 1 } });
    expect(Validadores.inteiro(1, 30)(new FormControl(2.5))).toEqual({ inteiro: true });
    expect(mensagemErroCampo({ required: true }, 'o CPF')).toBe('Preencha o CPF.');
    expect(mensagemErroCampo({ cpf: true }, 'o CPF')).toBe('CPF inválido. Confira os 11 números.');
  });

  it('usa modo demonstração sem variáveis e modo nuvem com elas', () => {
    expect(criarConfiguracao({ supabaseUrl: '', supabaseAnonKey: '' }).modo).toBe('demonstracao');
    expect(
      criarConfiguracao({ supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'anon' }).modo,
    ).toBe('nuvem');
  });
});
