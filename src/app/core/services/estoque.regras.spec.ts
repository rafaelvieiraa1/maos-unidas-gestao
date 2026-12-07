import type { LoteEstoque } from '../models';
import {
  calcularStatusAlerta,
  loteQueVenceAntes,
  ordenarFefo,
  paraLoteFefo,
  resumirAlertas,
  rotuloValidade,
} from './estoque.regras';

const HOJE = '2026-12-06';

function lote(
  id: string,
  nome: string,
  validade: string,
  entrada = '2026-11-26',
  qtd = 10,
): LoteEstoque {
  return {
    id,
    nome_item: nome,
    categoria: 'graos',
    quantidade_atual: qtd,
    unidade_medida: 'kg',
    data_validade: validade,
    data_entrada: entrada,
    status_alerta: 'verde',
    criado_em: '2026-11-26T10:00:00Z',
    sincronizado: true,
  };
}

describe('Regras FEFO (RF03)', () => {
  it.each([
    ['2026-12-01', 'vermelho'], // vencido
    ['2026-12-06', 'vermelho'], // vence hoje
    ['2026-12-10', 'vermelho'], // 4 dias
    ['2026-12-13', 'vermelho'], // 7 dias (limite)
    ['2026-12-14', 'amarelo'], // 8 dias
    ['2026-12-21', 'amarelo'], // 15 dias
    ['2026-12-26', 'amarelo'], // 20 dias (limite)
    ['2026-12-27', 'verde'], // 21 dias
    ['2027-01-20', 'verde'], // 45 dias
  ])('validade %s → %s', (validade, esperado) => {
    expect(calcularStatusAlerta(validade, HOJE)).toBe(esperado);
  });

  it('gera rótulos textuais explícitos', () => {
    expect(rotuloValidade(4)).toBe('Vence em 4 dias');
    expect(rotuloValidade(1)).toBe('Vence em 1 dia');
    expect(rotuloValidade(0)).toBe('Vence hoje');
    expect(rotuloValidade(-1)).toBe('Vencido há 1 dia');
    expect(rotuloValidade(-3)).toBe('Vencido há 3 dias');
  });

  it('ordena pela menor validade e, no empate, pela entrada mais antiga', () => {
    const lista = [
      lote('a', 'Arroz Branco', '2027-01-20'),
      lote('l', 'Leite em Pó', '2026-12-10'),
      lote('f2', 'Feijão Carioca', '2026-12-21', '2026-12-01'),
      lote('f1', 'Feijão Carioca', '2026-12-21', '2026-11-20'),
    ];
    expect(ordenarFefo(lista).map((l) => l.id)).toEqual(['l', 'f1', 'f2', 'a']);
    expect(lista[0].id).toBe('a'); // não altera a lista original
  });

  it('reproduz o painel da Tela 3 (4, 15 e 45 dias)', () => {
    const painel = ordenarFefo([
      lote('a', 'Arroz Branco', '2027-01-20'),
      lote('f', 'Feijão Carioca', '2026-12-21'),
      lote('l', 'Leite em Pó', '2026-12-10'),
    ]).map((l) => paraLoteFefo(l, HOJE));
    expect(painel.map((l) => [l.nome_item, l.status_alerta, l.rotulo_validade])).toEqual([
      ['Leite em Pó', 'vermelho', 'Vence em 4 dias'],
      ['Feijão Carioca', 'amarelo', 'Vence em 15 dias'],
      ['Arroz Branco', 'verde', 'Vence em 45 dias'],
    ]);
    expect(resumirAlertas(painel)).toEqual({ vermelho: 1, amarelo: 1, verde: 1 });
  });

  it('aponta o lote do mesmo item que deve sair antes (sem acento/maiúsculas)', () => {
    const antigo = lote('1', 'Leite em Pó', '2026-12-10');
    const novo = lote('2', 'leite em po', '2027-01-05');
    const vazio = lote('3', 'Leite em Pó', '2026-12-08', undefined, 0);
    const outro = lote('4', 'Arroz', '2026-12-07');
    expect(loteQueVenceAntes(novo, [antigo, novo, vazio, outro])?.id).toBe('1');
    expect(loteQueVenceAntes(antigo, [antigo, novo, vazio, outro])).toBeUndefined();
  });
});
