import {
  completarCpf,
  formatarCpfDigitando,
  gerarHashCpf,
  mascararCpf,
  somenteDigitos,
  validarCpf,
} from './cpf';

describe('CPF (minimização de dados)', () => {
  it('valida dígitos verificadores', () => {
    expect(validarCpf('529.982.247-25')).toBe(true);
    expect(validarCpf('52998224725')).toBe(true);
    expect(validarCpf('529.982.247-24')).toBe(false);
    expect(validarCpf('111.111.111-11')).toBe(false);
    expect(validarCpf('123')).toBe(false);
    expect(validarCpf('')).toBe(false);
  });

  it('completa CPFs fictícios com dígitos válidos', () => {
    expect(completarCpf('105482914')).toBe('10548291446');
    expect(validarCpf(completarCpf('208719302'))).toBe(true);
  });

  it('mascara exibindo só os 6 dígitos centrais (***.482.914-**)', () => {
    expect(mascararCpf('10548291446')).toBe('***.482.914-**');
    expect(mascararCpf('208.719.302-93')).toBe('***.719.302-**');
  });

  it('formata enquanto digita', () => {
    expect(formatarCpfDigitando('105')).toBe('105');
    expect(formatarCpfDigitando('1054829')).toBe('105.482.9');
    expect(formatarCpfDigitando('10548291446999')).toBe('105.482.914-46');
    expect(somenteDigitos('105.482.914-46')).toBe('10548291446');
  });

  it('gera hash PBKDF2 determinístico, irreversível e independente da formatação', async () => {
    const a = await gerarHashCpf('105.482.914-46');
    const b = await gerarHashCpf('10548291446');
    const c = await gerarHashCpf('20871930293');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).not.toContain('10548291446');
  });
});
