import { describe, expect, it } from 'vitest';
import { combos, isValidGame, priceCents, uniqueCombos } from '../src/core/games.ts';

describe('priceCents', () => {
  it('cobra 600 centavos por sextina', () => {
    expect(priceCents(6)).toBe(600);
    expect(priceCents(7)).toBe(4200);
    expect(priceCents(20)).toBe(23256000);
  });
});

describe('isValidGame', () => {
  it('aceita de 6 a 20 dezenas diferentes de 1 a 60', () => {
    expect(isValidGame([1, 2, 3, 4, 5, 60])).toBe(true);
    expect(isValidGame(Array.from({ length: 20 }, (_, i) => i + 1))).toBe(true);
  });

  it('recusa repetida, fora do intervalo, não inteira e tamanho errado', () => {
    expect(isValidGame([1, 2, 3, 4, 5, 5])).toBe(false);
    expect(isValidGame([1, 2, 3, 4, 5, 61])).toBe(false);
    expect(isValidGame([0, 1, 2, 3, 4, 5])).toBe(false);
    expect(isValidGame([1, 2, 3, 4, 5, 6.5])).toBe(false);
    expect(isValidGame([1, 2, 3, 4, 5])).toBe(false);
    expect(isValidGame(Array.from({ length: 21 }, (_, i) => i + 1))).toBe(false);
  });
});

describe('combos', () => {
  it('devolve todas as sextinas em ordem crescente, sem mudar a entrada', () => {
    const nums = [7, 6, 5, 4, 3, 2, 1];
    const all = combos(nums);
    expect(all).toHaveLength(7);
    expect(all[0]).toEqual([1, 2, 3, 4, 5, 6]);
    expect(all[6]).toEqual([2, 3, 4, 5, 6, 7]);
    expect(nums).toEqual([7, 6, 5, 4, 3, 2, 1]);
  });
});

describe('uniqueCombos', () => {
  it('não conta combinação repetida duas vezes', () => {
    expect(uniqueCombos([[1, 2, 3, 4, 5, 6], [6, 5, 4, 3, 2, 1]])).toBe(1);
    expect(uniqueCombos([[1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6]])).toBe(7);
  });

  it('sem jogos dá zero', () => {
    expect(uniqueCombos([])).toBe(0);
  });
});
