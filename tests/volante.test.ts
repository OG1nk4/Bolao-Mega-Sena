import { describe, expect, it } from 'vitest';
import { strokePath } from '../src/ui/volante.ts';

const strokes = (path: string): number => path.split('M').length - 1;

describe('strokePath', () => {
  it('é sempre igual para a mesma dezena e densidade', () => {
    expect(strokePath(10, 0.5)).toBe(strokePath(10, 0.5));
  });

  it('muda de uma dezena para outra', () => {
    const all = Array.from({ length: 60 }, (_, i) => strokePath(i + 1, 0.5));
    expect(new Set(all).size).toBe(60);
  });

  it('nunca perde traços quando a densidade sobe', () => {
    const counts = Array.from({ length: 11 }, (_, i) => strokes(strokePath(10, i / 10)));
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(counts[10]).toBeGreaterThan(counts[0]);
    expect(counts[0]).toBeGreaterThan(0);
  });

  it('trata densidade fora de 0 a 1 como o limite mais próximo', () => {
    expect(strokePath(7, -3)).toBe(strokePath(7, 0));
    expect(strokePath(7, 9)).toBe(strokePath(7, 1));
    expect(strokePath(7, Number.NaN)).toBe(strokePath(7, 0));
  });

  it('fica dentro do campo de 100 x 60', () => {
    for (let n = 1; n <= 60; n++) {
      const values = strokePath(n, 1).match(/-?\d+(\.\d+)?/g)!.map(Number);
      values.forEach((v, i) => {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(i % 2 === 0 ? 100 : 60);
      });
    }
  });
});
