import { describe, expect, it } from 'vitest';
import { path } from '../src/ui/slide.ts';

describe('path', () => {
  it('vai direto à aba vizinha', () => {
    expect(path(0, 1)).toEqual([0, 1]);
    expect(path(2, 1)).toEqual([2, 1]);
  });
  it('mostra a aba pulada no meio, nos dois sentidos', () => {
    expect(path(0, 2)).toEqual([0, 1, 2]);
    expect(path(2, 0)).toEqual([2, 1, 0]);
  });
});
