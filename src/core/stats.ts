import type { Draw } from './types.ts';

// Todas as funções esperam o histórico em ordem de concurso.

/** Saídas de cada dezena; índice = dezena (0 não é usado). */
export function frequency(d: Draw[]): number[] {
  const count = new Array<number>(61).fill(0);
  for (const { nums } of d) for (const n of nums) count[n]++;
  return count;
}

/** Concursos desde a última saída de cada dezena; 0 = saiu no último. Quem nunca saiu fica com o total. */
export function delay(d: Draw[]): number[] {
  const since = new Array<number>(61).fill(d.length);
  since[0] = 0;
  d.forEach(({ nums }, i) => {
    for (const n of nums) since[n] = d.length - 1 - i;
  });
  return since;
}

/** Sorteios por quantidade de dezenas pares; índice de 0 a 6. */
export function parity(d: Draw[]): number[] {
  const count = new Array<number>(7).fill(0);
  for (const { nums } of d) count[nums.filter((n) => n % 2 === 0).length]++;
  return count;
}

/** Quantas dezenas vão até 31 (as que cabem em uma data). */
export function lowCount(nums: number[]): number {
  return nums.filter((n) => n <= 31).length;
}

export type Bucket = {
  key: '0-1' | '2' | '3' | '4' | '5-6';
  draws: number;
  /** ganhadores da quina por R$ 1 milhão arrecadado, somando o grupo */
  quinaPerMillion: number;
  /** média simples do prêmio da quina, em centavos; null se ninguém ganhou */
  avgQuinaPrize: number | null;
};

const BUCKET_KEYS: Bucket['key'][] = ['0-1', '2', '3', '4', '5-6'];
/** índice em BUCKET_KEYS a partir de lowCount (0 a 6) */
const BUCKET_OF_LOW = [0, 0, 1, 2, 3, 4, 4];

/** Ganhadores e prêmio da quina conforme as dezenas baixas sorteadas. Ignora sorteio sem arrecadação. */
export function popularity(d: Draw[]): Bucket[] {
  const sums = BUCKET_KEYS.map(() => ({ draws: 0, winners: 0, revenue: 0, prizes: 0, paid: 0 }));
  for (const { nums, t5, revenue } of d) {
    if (revenue === null) continue;
    const s = sums[BUCKET_OF_LOW[lowCount(nums)]];
    s.draws++;
    s.winners += t5.winners;
    s.revenue += revenue;
    if (t5.winners > 0) {
      s.prizes += t5.prize;
      s.paid++;
    }
  }
  return sums.map((s, i) => ({
    key: BUCKET_KEYS[i],
    draws: s.draws,
    // revenue está em centavos: 1e8 centavos = R$ 1 milhão
    quinaPerMillion: s.revenue > 0 ? (s.winners * 1e8) / s.revenue : 0,
    avgQuinaPrize: s.paid > 0 ? Math.round(s.prizes / s.paid) : null,
  }));
}

/** Em quantos concursos o jogo teria feito quadra, quina ou sena (só a maior faixa de cada um). */
export function pastHits(nums: number[], d: Draw[]): { quadra: number; quina: number; sena: number } {
  const picked = new Set(nums);
  const found = { quadra: 0, quina: 0, sena: 0 };
  for (const draw of d) {
    const hits = draw.nums.filter((n) => picked.has(n)).length;
    if (hits === 4) found.quadra++;
    else if (hits === 5) found.quina++;
    else if (hits === 6) found.sena++;
  }
  return found;
}
