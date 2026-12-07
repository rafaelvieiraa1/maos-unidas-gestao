import { FormControl, Validators } from '@angular/forms';
import { adicionarDias, hojeIso } from '../../core/utils/datas';
import { Validadores, mensagemErroCampo } from './validadores';

const validar = (validador: (c: FormControl) => unknown, valor: unknown) =>
  validador(new FormControl(valor));

describe('Validadores dos formulários (1ª camada de validação)', () => {
  it('semHtml recusa < e > (defesa contra XSS armazenado)', () => {
    expect(validar(Validadores.semHtml, 'Maria <script>')).toEqual({ html: true });
    expect(validar(Validadores.semHtml, 'Maria José')).toBeNull();
    expect(validar(Validadores.semHtml, 42)).toBeNull();
  });

  it('cpf aceita vazio e CPF válido, recusa dígitos inválidos', () => {
    expect(validar(Validadores.cpf, '')).toBeNull();
    expect(validar(Validadores.cpf, '529.982.247-25')).toBeNull();
    expect(validar(Validadores.cpf, '111.111.111-11')).toEqual({ cpf: true });
  });

  it('telefone exige DDD + 8 ou 9 dígitos', () => {
    expect(validar(Validadores.telefone, '')).toBeNull();
    expect(validar(Validadores.telefone, '(83) 99999-0000')).toBeNull();
    expect(validar(Validadores.telefone, '(83) 3222-0000')).toBeNull();
    expect(validar(Validadores.telefone, '9999')).toEqual({ telefone: true });
  });

  it('senhaForte exige 8+ caracteres com letras e números', () => {
    expect(validar(Validadores.senhaForte, '')).toBeNull();
    expect(validar(Validadores.senhaForte, 'Voluntario2026')).toBeNull();
    expect(validar(Validadores.senhaForte, 'abcdefgh')).toEqual({ senhaFraca: true });
    expect(validar(Validadores.senhaForte, 'a1')).toEqual({ senhaFraca: true });
  });

  it('inteiro respeita mínimo e máximo', () => {
    const moradores = Validadores.inteiro(1, 20);
    expect(validar(moradores, null)).toBeNull();
    expect(validar(moradores, '')).toBeNull();
    expect(validar(moradores, 4)).toBeNull();
    expect(validar(moradores, 2.5)).toEqual({ inteiro: true });
    expect(validar(moradores, 0)).toEqual({ minimo: { min: 1 } });
    expect(validar(moradores, 21)).toEqual({ maximo: { max: 20 } });
  });

  it('datas: formato válido, não futura e não passada', () => {
    const hoje = hojeIso();
    expect(validar(Validadores.data, '')).toBeNull();
    expect(validar(Validadores.data, hoje)).toBeNull();
    expect(validar(Validadores.data, '2026-02-30')).toEqual({ data: true });

    expect(validar(Validadores.dataNaoFutura, hoje)).toBeNull();
    expect(validar(Validadores.dataNaoFutura, adicionarDias(hoje, 1))).toEqual({
      dataFutura: true,
    });

    expect(validar(Validadores.dataNaoPassada, hoje)).toBeNull();
    expect(validar(Validadores.dataNaoPassada, adicionarDias(hoje, -1))).toEqual({
      dataPassada: true,
    });
  });
});

describe('mensagemErroCampo — mensagens em português simples', () => {
  it.each([
    [{ required: true }, 'Preencha o nome.'],
    [{ html: true }, 'Não use os sinais < ou >.'],
    [{ cpf: true }, 'CPF inválido. Confira os 11 números.'],
    [{ telefone: true }, 'Telefone inválido. Use DDD + número.'],
    [{ email: true }, 'E-mail inválido.'],
    [{ senhaFraca: true }, 'A senha precisa ter 8 ou mais caracteres, com letras e números.'],
    [{ minlength: { requiredLength: 3 } }, 'Use pelo menos 3 caracteres.'],
    [{ maxlength: { requiredLength: 280 } }, 'Use no máximo 280 caracteres.'],
    [{ inteiro: true }, 'Use um número inteiro.'],
    [{ minimo: { min: 1 } }, 'O mínimo é 1.'],
    [{ maximo: { max: 20 } }, 'O máximo é 20.'],
    [{ data: true }, 'Data inválida.'],
    [{ dataFutura: true }, 'A data não pode ser no futuro.'],
    [{ dataPassada: true }, 'A data não pode ser no passado.'],
    [{ desconhecido: true }, 'Confira o nome.'],
  ])('%o → "%s"', (erros, esperado) => {
    expect(mensagemErroCampo(erros, 'o nome')).toBe(esperado);
  });

  it('sem erro, sem mensagem', () => {
    expect(mensagemErroCampo(null, 'o nome')).toBe('');
    expect(mensagemErroCampo(undefined, 'o nome')).toBe('');
  });

  it('integra com os validadores nativos do Angular', () => {
    const campo = new FormControl('', [Validators.required, Validadores.semHtml]);
    expect(mensagemErroCampo(campo.errors, 'o nome')).toBe('Preencha o nome.');
    campo.setValue('<b>');
    expect(mensagemErroCampo(campo.errors, 'o nome')).toBe('Não use os sinais < ou >.');
  });
});
