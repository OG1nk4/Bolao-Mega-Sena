import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { delay, frequency, lowCount, parity, pastHits, popularity } from '../src/core/stats.ts';
import type { Draw } from '../src/core/types.ts';

function draw(n: number, nums: number[], winners: number, prize: number, revenue: number | null): Draw {
  const none = { winners: 0, prize: 0 };
  return { n, date: '2000-01-01', nums, t6: none, t5: { winners, prize }, t4: none, revenue };
}

// baixas (<= 31): 6, 6 e 2
const three = [
  draw(1, [1, 2, 3, 4, 5, 6], 10, 1000, 200_000_000),
  draw(2, [1, 2, 3, 7, 9, 11], 30, 2001, 300_000_000),
  draw(3, [1, 8, 40, 42, 44, 60], 0, 0, 100_000_000),
];

/** vetor de `size` zeros com os valores informados */
function table(size: number, values: Record<number, number>): number[] {
  return Array.from({ length: size }, (_, i) => values[i] ?? 0);
}

describe('frequency', () => {
  it('conta as saídas de cada dezena', () => {
    expect(frequency(three)).toEqual(
      table(61, { 1: 3, 2: 2, 3: 2, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1, 11: 1, 40: 1, 42: 1, 44: 1, 60: 1 }),
    );
  });
});

describe('delay', () => {
  it('conta os concursos desde a última saída', () => {
    const expected = Array.from({ length: 61 }, () => 3); // nunca saiu
    expected[0] = 0;
    for (const n of [4, 5, 6]) expected[n] = 2;
    for (const n of [2, 3, 7, 9, 11]) expected[n] = 1;
    for (const n of [1, 8, 40, 42, 44, 60]) expected[n] = 0;
    expect(delay(three)).toEqual(expected);
  });
});

describe('parity', () => {
  it('conta os sorteios por quantidade de pares', () => {
    // 3 pares, 1 par (só o 2), 5 pares
    expect(parity(three)).toEqual([0, 1, 0, 1, 0, 1, 0]);
  });
});

describe('lowCount', () => {
  it('conta as dezenas até 31', () => {
    expect(lowCount([31, 32, 1, 60, 2, 3])).toBe(4);
  });
});

describe('popularity', () => {
  it('agrupa por dezenas baixas, juntando ganhadores e arrecadação', () => {
    // 5-6: 40 ganhadores em R$ 5 milhões; média (1000 + 2001) / 2 arredondada
    expect(popularity(three)).toEqual([
      { key: '0-1', draws: 0, quinaPerMillion: 0, avgQuinaPrize: null },
      { key: '2', draws: 1, quinaPerMillion: 0, avgQuinaPrize: null },
      { key: '3', draws: 0, quinaPerMillion: 0, avgQuinaPrize: null },
      { key: '4', draws: 0, quinaPerMillion: 0, avgQuinaPrize: null },
      { key: '5-6', draws: 2, quinaPerMillion: 8, avgQuinaPrize: 1501 },
    ]);
  });

  it('ignora sorteio sem arrecadação', () => {
    const extra = draw(4, [1, 2, 3, 4, 5, 6], 999, 999_999, null);
    expect(popularity([...three, extra])).toEqual(popularity(three));
  });
});

describe('pastHits', () => {
  it('conta cada concurso só na maior faixa acertada', () => {
    expect(pastHits([1, 2, 3, 4, 5, 6], three)).toEqual({ quadra: 0, quina: 0, sena: 1 });
    expect(pastHits([1, 2, 3, 4, 5, 7], three)).toEqual({ quadra: 1, quina: 1, sena: 0 });
    expect(pastHits([1, 2, 3, 4, 5, 6, 7, 9, 11], three)).toEqual({ quadra: 0, quina: 0, sena: 2 });
  });
});

describe('histórico real até o concurso 3099', () => {
  const all: Draw[] = JSON.parse(readFileSync(new URL('../public/data/draws.json', import.meta.url), 'utf8'));
  const history = all.filter((d) => d.n <= 3099);

  it('bate a frequência das dezenas 10 e 26', () => {
    const f = frequency(history);
    expect(f[10]).toBe(365);
    expect(f[26]).toBe(250);
  });

  it('bate os ganhadores de quina por milhão arrecadado', () => {
    const buckets = popularity(history);
    const rate = (key: string) => buckets.find((b) => b.key === key)!.quinaPerMillion;
    expect(Math.abs(rate('5-6') - 3.45)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(rate('0-1') - 1.38)).toBeLessThanOrEqual(0.05);
  });
});
