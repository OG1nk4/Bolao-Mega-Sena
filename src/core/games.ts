/** Preço da aposta simples (6 dezenas), em centavos. */
const SINGLE_BET_CENTS = 600;

/** Sextinas possíveis entre 60 dezenas. */
export const TOTAL_COMBINATIONS = 50063860;

/** Jogo válido: de 6 a 20 dezenas diferentes, inteiras, de 1 a 60. */
export function isValidGame(nums: number[]): boolean {
  return (
    nums.length >= 6 &&
    nums.length <= 20 &&
    nums.every((n) => Number.isInteger(n) && n >= 1 && n <= 60) &&
    new Set(nums).size === nums.length
  );
}

/** Quantas sextinas cabem em um jogo de `size` dezenas. */
function sextetCount(size: number): number {
  let total = 1;
  for (let i = 1; i <= 6; i++) total = (total * (size - 6 + i)) / i;
  return total;
}

/** Preço em centavos de um jogo de `size` dezenas (6 a 20). */
export function priceCents(size: number): number {
  return sextetCount(size) * SINGLE_BET_CENTS;
}

/** Todas as sextinas de um jogo, cada uma em ordem crescente. */
export function combos(nums: number[]): number[][] {
  const sorted = [...nums].sort((a, b) => a - b);
  const all: number[][] = [];
  const picked: number[] = [];

  const pick = (from: number): void => {
    if (picked.length === 6) {
      all.push([...picked]);
      return;
    }
    // para quando não sobram dezenas suficientes para completar 6
    for (let i = from; i <= sorted.length - (6 - picked.length); i++) {
      picked.push(sorted[i]);
      pick(i + 1);
      picked.pop();
    }
  };

  pick(0);
  return all;
}

/** Sextinas diferentes cobertas por todos os jogos juntos. */
export function uniqueCombos(games: number[][]): number {
  const seen = new Set<string>();
  for (const game of games) {
    for (const combo of combos(game)) seen.add(combo.join('-'));
  }
  return seen.size;
}
