import {
  adicionarDias,
  diaDaSemana,
  diasEntre,
  ehDataIsoValida,
  formatarDataBr,
  mesReferencia,
  nomeMesAno,
  proximoDiaDaSemana,
  proximoMesReferencia,
} from './datas';

describe('datas', () => {
  it('calcula o mês de referência AAAA-MM da trava mensal', () => {
    expect(mesReferencia(new Date(2026, 11, 6, 10, 0))).toBe('2026-12');
    expect(mesReferencia(new Date(2027, 0, 1, 0, 0))).toBe('2027-01');
    expect(nomeMesAno('2026-12')).toBe('Dezembro/2026');
    expect(proximoMesReferencia('2026-12')).toBe('2027-01');
    expect(proximoMesReferencia('2027-01')).toBe('2027-02');
  });

  it('conta dias entre datas sem erro de fuso/horário de verão', () => {
    expect(diasEntre('2026-12-06', '2026-12-10')).toBe(4);
    expect(diasEntre('2026-12-06', '2026-12-06')).toBe(0);
    expect(diasEntre('2026-12-06', '2026-12-01')).toBe(-5);
    expect(diasEntre('2026-12-31', '2027-01-01')).toBe(1);
    expect(adicionarDias('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('valida e formata datas', () => {
    expect(ehDataIsoValida('2026-02-30')).toBe(false);
    expect(ehDataIsoValida('2028-02-29')).toBe(true);
    expect(ehDataIsoValida('06/12/2026')).toBe(false);
    expect(formatarDataBr('2026-12-04')).toBe('04/12/2026');
    expect(diaDaSemana('2026-12-12')).toBe('Sábado');
  });

  it('encontra o próximo sábado (ou hoje, se for sábado)', () => {
    expect(proximoDiaDaSemana(6, '2026-12-06')).toBe('2026-12-12'); // domingo → sábado seguinte
    expect(proximoDiaDaSemana(6, '2026-12-12')).toBe('2026-12-12');
  });
});
