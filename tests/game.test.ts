import { describe, expect, it } from 'vitest';
import { TOTAL_COMBINATIONS } from '../src/core/games.ts';
import { bucketKey, oneIn, splitsMore } from '../src/ui/game.ts';

const range = (from: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + i);

describe('oneIn', () => {
  it('divide o total de combinações pelas sextinas do jogo', () => {
    expect(TOTAL_COMBINATIONS).toBe(50063860);
    expect(oneIn(6)).toBe(50063860);
    expect(oneIn(7)).toBe(7151980);
    expect(oneIn(20)).toBe(1292);
  });
});

describe('splitsMore', () => {
  it('vale quando pelo menos 5 em cada 6 dezenas vão até 31', () => {
    expect(splitsMore([1, 2, 3, 4, 5, 6])).toBe(true);
    expect(splitsMore([1, 2, 3, 4, 5, 60])).toBe(true);
    expect(splitsMore([1, 2, 3, 4, 59, 60])).toBe(false);
    expect(splitsMore([...range(1, 6), 60])).toBe(true);
    expect(splitsMore([...range(1, 6), 59, 60])).toBe(false);
  });
});

describe('bucketKey', () => {
  it('usa as dezenas até 31 em um jogo de 6', () => {
    expect(bucketKey([1, 40, 41, 42, 43, 44])).toBe('0-1');
    expect(bucketKey([1, 2, 41, 42, 43, 44])).toBe('2');
    expect(bucketKey([1, 2, 3, 42, 43, 44])).toBe('3');
    expect(bucketKey([1, 2, 3, 4, 43, 44])).toBe('4');
    expect(bucketKey([1, 2, 3, 4, 5, 44])).toBe('5-6');
  });

  it('em jogo maior usa a proporção, sem passar para 5-6 antes do carimbo', () => {
    expect(bucketKey([...range(1, 5), ...range(40, 5)])).toBe('3');
    // 6 em 8 = 4,5 em cada 6: não chega a 5
    expect(bucketKey([...range(1, 6), 59, 60])).toBe('4');
    expect(bucketKey(range(1, 20))).toBe('5-6');
  });
});
