import { combos } from './games.ts';
import type { Bolao, Draw } from './types.ts';

export type Result =
  /** concurso ausente nos dados */
  | { status: 'pending' }
  /** sem participantes, sem cotas válidas ou sem jogos */
  | { status: 'incomplete' }
  | {
      status: 'done';
      /** dezenas acertadas em cada jogo, na ordem de `Bolao.games` */
      hits: number[];
      /** sextinas premiadas em cada faixa */
      tiers: { t4: number; t5: number; t6: number };
      /** centavos */
      total: number;
      shares: { name: string; cents: number }[];
      /** centavos que sobram da divisão por cota */
      remainder: number;
      /** acertou faixa cujo valor oficial é 0 */
      missingPrize: boolean;
    };

/** Valor da cota em centavos, arredondado para cima, e o que sobra; null sem cotas. */
export function quotaValue(
  costCents: number,
  totalQuotas: number,
): { each: number; surplus: number } | null {
  if (!Number.isSafeInteger(totalQuotas) || totalQuotas <= 0) return null;
  const each = Math.ceil(costCents / totalQuotas);
  return { each, surplus: each * totalQuotas - costCents };
}

/** Confere os jogos do bolão e divide o prêmio por cota. */
export function settle(b: Bolao, draws: Draw[]): Result {
  const totalQuotas = b.people.reduce((sum, p) => sum + p.quotas, 0);
  const validQuotas = b.people.every((p) => Number.isSafeInteger(p.quotas) && p.quotas >= 0);
  if (!validQuotas || totalQuotas === 0 || b.games.length === 0) return { status: 'incomplete' };

  const draw = draws.find((d) => d.n === b.contest);
  if (!draw) return { status: 'pending' };

  const drawn = new Set(draw.nums);
  const countHits = (nums: number[]): number => nums.filter((n) => drawn.has(n)).length;

  const tiers = { t4: 0, t5: 0, t6: 0 };
  // jogos repetidos são apostas separadas: cada um conta
  for (const game of b.games) {
    for (const combo of combos(game)) {
      const hit = countHits(combo);
      if (hit === 4) tiers.t4++;
      else if (hit === 5) tiers.t5++;
      else if (hit === 6) tiers.t6++;
    }
  }

  const keys = ['t4', 't5', 't6'] as const;
  const total = keys.reduce((sum, k) => sum + tiers[k] * draw[k].prize, 0);

  // BigInt: total x cotas pode passar do maior inteiro exato de number
  const shares = b.people.map((p) => ({
    name: p.name,
    cents: Number((BigInt(total) * BigInt(p.quotas)) / BigInt(totalQuotas)),
  }));

  return {
    status: 'done',
    hits: b.games.map(countHits),
    tiers,
    total,
    shares,
    remainder: total - shares.reduce((sum, s) => sum + s.cents, 0),
    missingPrize: keys.some((k) => tiers[k] > 0 && draw[k].prize === 0),
  };
}
