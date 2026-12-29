import { describe, expect, it } from 'vitest';
import { STYLES, surprise } from '../src/core/surprise.ts';
import type { Draw } from '../src/core/types.ts';

const draw = (contest: number, nums: number[]): Draw =>
  ({ contest, date: '2026-01-01', nums, revenue: null }) as unknown as Draw;

// 41 a 46 saem sempre; o último sorteio é 1 a 6
const draws = [...Array.from({ length: 5 }, (_, i) => draw(i + 1, [41, 42, 43, 44, 45, 46])), draw(6, [1, 2, 3, 4, 5, 6])];

function seeded(seed: number): () => number {
  let a = seed;
  return () => (a = (a * 48271) % 2147483647) / 2147483647;
}

const many = (style: (typeof STYLES)[number]['key'], size: number): number[][] =>
  Array.from({ length: 200 }, (_, i) => surprise(draws, style, size, seeded(i + 1)));

describe('surprise', () => {
  it('dá dezenas distintas, em ordem, de 1 a 60, no tamanho pedido', () => {
    for (const { key } of STYLES)
      for (const size of [6, 13, 20])
        for (const nums of many(key, size)) {
          expect(new Set(nums).size).toBe(size);
          expect([...nums].sort((a, b) => a - b)).toEqual(nums);
          expect(nums[0]).toBeGreaterThanOrEqual(1);
          expect(nums[size - 1]).toBeLessThanOrEqual(60);
        }
  });
  it('menos disputada: no máximo 1 em cada 6 dezenas até 31', () => {
    for (const size of [6, 12, 20])
      for (const nums of many('calma', size)) expect(nums.filter((n) => n <= 31).length).toBeLessThanOrEqual(Math.floor(size / 6));
  });
  it('mais sorteadas: sai das 20 com mais saídas', () => {
    // 21 a 40 saem em dois sorteios, 41 a 44 em um só
    const block = (from: number) => [0, 1, 2, 3, 4, 5].map((i) => from + i);
    const rich = [21, 27, 33, 35, 21, 27, 33, 35].map((from, i) => draw(i + 1, block(from)));
    const history = [...rich, draw(9, [41, 42, 43, 44, 39, 40])];
    for (let i = 1; i <= 100; i++)
      for (const n of surprise(history, 'quentes', 20, seeded(i))) expect(n >= 21 && n <= 40).toBe(true);
  });
  it('atrasadas: deixa de fora as que acabaram de sair', () => {
    const all = many('atrasadas', 20).flat();
    for (const n of [1, 2, 3, 4, 5, 6, 41, 46]) expect(all).not.toContain(n);
  });
  it('varia de um jogo para outro', () => {
    expect(new Set(many('calma', 6).map(String)).size).toBeGreaterThan(150);
  });
});
