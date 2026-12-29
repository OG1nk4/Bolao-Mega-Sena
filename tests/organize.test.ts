import { describe, expect, it } from 'vitest';
import {
  MAX_QUOTAS,
  changeBolao,
  createBolao,
  gameProblem,
  parseCount,
  personProblem,
  removeBolao,
  restoreCopy,
  sums,
} from '../src/core/organize.ts';
import { MAX_GAMES, MAX_PEOPLE, exportJson, loadAll, saveAll } from '../src/core/store.ts';
import type { Bolao } from '../src/core/types.ts';

function fakeStorage(): Storage & { full: boolean } {
  const data = new Map<string, string>();
  return {
    full: false,
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: () => null,
    removeItem: (k) => void data.delete(k),
    setItem(k, v) {
      if (this.full) throw new Error('cheio');
      data.set(k, v);
    },
  };
}

const range = (count: number): number[] => Array.from({ length: count }, (_, i) => i + 1);

const bolao = (over: Partial<Bolao> = {}): Bolao => ({
  id: 'a',
  name: 'Firma',
  contest: 1,
  people: [
    { name: 'Ana', quotas: 2, paid: true },
    { name: 'Bia', quotas: 1, paid: false },
  ],
  games: [[4, 5, 30, 33, 41, 10, 11]],
  receipt: '',
  ...over,
});

function stored(...list: Bolao[]) {
  const s = fakeStorage();
  expect(saveAll(s, list)).toBe(true);
  return s;
}

describe('parseCount', () => {
  it('aceita só inteiros de 1 ao máximo', () => {
    expect(parseCount(' 12 ', MAX_QUOTAS)).toBe(12);
    for (const bad of ['', '0', '-1', '1.5', '1e3', 'abc', '10000']) expect(parseCount(bad, MAX_QUOTAS)).toBeNull();
  });
});

describe('createBolao', () => {
  it('guarda com ids diferentes', () => {
    const s = fakeStorage();
    createBolao(s, ' Um ', 10);
    createBolao(s, 'Um', 10);
    const all = loadAll(s);
    expect(all.map((b) => b.name)).toEqual(['Um', 'Um']);
    expect(all[0].id).not.toBe(all[1].id);
  });

  it('avisa quando o navegador recusa', () => {
    const s = fakeStorage();
    s.full = true;
    expect(createBolao(s, 'Um', 10)).toMatchObject({ ok: false });
  });
});

describe('changeBolao', () => {
  it('preserva o que outra aba gravou', () => {
    const s = stored(bolao());
    const seen = bolao();
    saveAll(s, [bolao({ receipt: 'XYZ' }), bolao({ id: 'b' })]);
    expect(changeBolao(s, seen, (b) => void (b.name = 'Novo')).ok).toBe(true);
    expect(loadAll(s)).toEqual([bolao({ receipt: 'XYZ', name: 'Novo' }), bolao({ id: 'b' })]);
  });

  it('não mexe em uma posição que outra aba mudou', () => {
    const s = stored(bolao({ people: [{ name: 'Bia', quotas: 1, paid: false }] }));
    const r = changeBolao(s, bolao(), (b) => void b.people.splice(0, 1), 'people');
    expect(r).toMatchObject({ ok: false, stale: true });
    expect(loadAll(s)[0].people).toHaveLength(1);
  });

  it('não recria um bolão excluído em outra aba', () => {
    const s = stored();
    expect(changeBolao(s, bolao(), (b) => void (b.name = 'x'))).toMatchObject({ ok: false, stale: true });
    expect(loadAll(s)).toEqual([]);
  });

  it('recusa o que passa dos limites ou não cabe no navegador, sem perder o guardado', () => {
    const s = stored(bolao());
    expect(changeBolao(s, bolao(), (b) => void (b.name = 'x'.repeat(81)))).toMatchObject({ ok: false, stale: false });
    s.full = true;
    expect(changeBolao(s, bolao(), (b) => void (b.name = 'x'))).toMatchObject({ ok: false, stale: false });
    expect(loadAll(s)).toEqual([bolao()]);
  });
});

it('removeBolao tira só o pedido', () => {
  const s = stored(bolao(), bolao({ id: 'b' }));
  expect(removeBolao(s, 'a')).toBeNull();
  expect(loadAll(s).map((b) => b.id)).toEqual(['b']);
});

describe('limites', () => {
  it('barra jogos e participantes a mais', () => {
    expect(gameProblem(bolao(), range(6))).toBeNull();
    expect(gameProblem(bolao({ games: Array(MAX_GAMES).fill(range(6)) }), range(6))).toMatch('100 jogos');
    // cada jogo de 20 dezenas são 38.760 combinações: cabem 12
    expect(gameProblem(bolao({ games: Array(11).fill(range(20)) }), range(20))).toBeNull();
    expect(gameProblem(bolao({ games: Array(12).fill(range(20)) }), range(20))).toMatch('500.000');
    expect(personProblem(bolao())).toBeNull();
    expect(personProblem(bolao({ people: Array(MAX_PEOPLE).fill(bolao().people[0]) }))).toMatch('100 participantes');
  });
});

describe('sums', () => {
  it('soma custo, cotas e chance sem repetir combinações', () => {
    expect(sums(bolao())).toEqual({ cost: 4200, quotas: 3, paid: 2, quota: { each: 1400, surplus: 0 }, sextets: 7, unique: 7 });
    const game = range(6);
    expect(sums(bolao({ games: [game, game] }))).toMatchObject({ cost: 1200, sextets: 2, unique: 1 });
  });

  it('não divide sem jogos ou sem participantes', () => {
    expect(sums(bolao({ games: [] })).quota).toBeNull();
    expect(sums(bolao({ people: [] })).quota).toBeNull();
  });
});

describe('restoreCopy', () => {
  it('junta sem trocar o que existe, e repetir não duplica', () => {
    const s = stored(bolao({ name: 'Atual' }), bolao({ id: 'c' }));
    const copy = exportJson([bolao({ name: 'Antigo' }), bolao({ id: 'b' }), bolao({ id: 'c' })]);
    expect(restoreCopy(s, copy)).toEqual({ added: 1, same: 1, copies: 1 });
    const all = loadAll(s);
    expect(all.map((b) => b.name)).toEqual(['Atual', 'Firma', 'Antigo (cópia)', 'Firma']);
    expect(new Set(all.map((b) => b.id)).size).toBe(4);
    expect(restoreCopy(s, copy)).toEqual({ added: 0, same: 3, copies: 0 });
    expect(loadAll(s)).toEqual(all);
  });

  it('encurta o nome da cópia sem partir um emoji', () => {
    const s = stored(bolao());
    const kept = 'x'.repeat(71);
    expect(restoreCopy(s, exportJson([bolao({ name: `${kept}🍀🍀` })]))).toMatchObject({ copies: 1 });
    expect(loadAll(s)[1].name).toBe(`${kept} (cópia)`);
    restoreCopy(s, exportJson([bolao({ name: `${kept.slice(1)}🍀🍀` })]));
    expect(loadAll(s)[2].name).toBe(`${kept.slice(1)}🍀 (cópia)`);
    expect(loadAll(s)[2].name).toHaveLength(80);
  });

  it('não altera nada com arquivo inválido ou navegador cheio', () => {
    const s = stored(bolao());
    expect(restoreCopy(s, '{"x":')).toBeTypeOf('string');
    s.full = true;
    expect(restoreCopy(s, exportJson([bolao({ id: 'b' })]))).toBeTypeOf('string');
    expect(loadAll(s)).toEqual([bolao()]);
  });
});
