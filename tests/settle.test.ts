import { describe, expect, it } from 'vitest';
import { quotaValue, settle } from '../src/core/settle.ts';
import type { Bolao, Draw } from '../src/core/types.ts';

const draw: Draw = {
  n: 1,
  date: '2026-01-01',
  nums: [4, 5, 30, 33, 41, 52],
  t6: { winners: 0, prize: 0 },
  t5: { winners: 10, prize: 100000 },
  t4: { winners: 100, prize: 1000 },
  revenue: null,
};

const game = [4, 5, 30, 33, 41, 10, 11];

function bolao(over: Partial<Bolao> = {}): Bolao {
  return {
    id: 'a',
    name: 'Firma',
    contest: 1,
    people: [
      { name: 'Ana', quotas: 2, paid: true },
      { name: 'Bia', quotas: 1, paid: false },
    ],
    games: [game],
    receipt: '',
    ...over,
  };
}

function done(b: Bolao, draws: Draw[] = [draw]) {
  const r = settle(b, draws);
  if (r.status !== 'done') throw new Error(`status ${r.status}`);
  return r;
}

describe('settle', () => {
  it('confere as sextinas e divide por cota, com a sobra à parte', () => {
    const r = done(bolao());
    expect(r.hits).toEqual([5]);
    expect(r.tiers).toEqual({ t4: 5, t5: 2, t6: 0 });
    expect(r.total).toBe(205000);
    expect(r.shares).toEqual([
      { name: 'Ana', cents: 136666 },
      { name: 'Bia', cents: 68333 },
    ]);
    expect(r.remainder).toBe(1);
    expect(r.missingPrize).toBe(false);
  });

  it('conta cada jogo repetido como uma aposta a mais', () => {
    const r = done(bolao({ games: [game, game] }));
    expect(r.hits).toEqual([5, 5]);
    expect(r.tiers).toEqual({ t4: 10, t5: 4, t6: 0 });
    expect(r.total).toBe(410000);
  });

  it('paga a sena e as quinas de um jogo de 7 dezenas', () => {
    const d = { ...draw, t6: { winners: 1, prize: 5000000000 } };
    const r = done(bolao({ games: [[4, 5, 30, 33, 41, 52, 1]] }), [d]);
    expect(r.tiers).toEqual({ t4: 0, t5: 6, t6: 1 });
    expect(r.total).toBe(5000600000);
  });

  it('dá zero a todos quando não há prêmio', () => {
    const r = done(bolao({ games: [[1, 2, 3, 6, 7, 8]] }));
    expect(r.total).toBe(0);
    expect(r.shares.map((s) => s.cents)).toEqual([0, 0]);
    expect(r.remainder).toBe(0);
    expect(r.missingPrize).toBe(false);
  });

  it('divide sem perder centavos com números grandes', () => {
    const d = { ...draw, t6: { winners: 1, prize: 100000000001 } };
    const r = done(
      bolao({
        games: [[4, 5, 30, 33, 41, 52]],
        people: [
          { name: 'Ana', quotas: 999999, paid: true },
          { name: 'Bia', quotas: 1, paid: true },
        ],
      }),
      [d],
    );
    expect(r.shares.map((s) => s.cents)).toEqual([99999900000, 100000]);
    expect(r.remainder).toBe(1);
  });

  it('avisa quando a faixa acertada está sem valor oficial', () => {
    const d = { ...draw, t5: { winners: 0, prize: 0 } };
    expect(done(bolao(), [d]).missingPrize).toBe(true);
  });

  it('fica pendente quando o concurso não está nos dados', () => {
    expect(settle(bolao({ contest: 2 }), [draw])).toEqual({ status: 'pending' });
    expect(settle(bolao(), [])).toEqual({ status: 'pending' });
  });

  it.each([
    ['sem participantes', { people: [] }],
    ['sem cotas', { people: [{ name: 'Ana', quotas: 0, paid: false }] }],
    ['sem jogos', { games: [] }],
    ['com cota fracionada', { people: [{ name: 'Ana', quotas: 1.5, paid: false }] }],
    ['com cota negativa', { people: [{ name: 'Ana', quotas: -1, paid: false }] }],
  ])('fica incompleto %s, mesmo antes do sorteio', (_, over) => {
    expect(settle(bolao(over), [draw])).toEqual({ status: 'incomplete' });
    expect(settle(bolao({ ...over, contest: 2 }), [draw])).toEqual({ status: 'incomplete' });
  });
});

describe('quotaValue', () => {
  it('arredonda a cota para cima e informa a sobra', () => {
    expect(quotaValue(1000, 3)).toEqual({ each: 334, surplus: 2 });
    expect(quotaValue(4200, 3)).toEqual({ each: 1400, surplus: 0 });
  });

  it('não divide sem cotas', () => {
    expect(quotaValue(4200, 0)).toBeNull();
  });

  it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'não divide com total de cotas %s',
    (totalQuotas) => {
      expect(quotaValue(4200, totalQuotas)).toBeNull();
    },
  );
});
