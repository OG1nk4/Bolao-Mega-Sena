import { delay, frequency } from './stats.ts';
import type { Draw } from './types.ts';

/** Jeitos de montar a surpresinha, na ordem em que o botão alterna. Nenhum muda a chance de ganhar. */
export const STYLES = [
  {
    key: 'calma',
    name: 'Menos disputada',
    why: 'Quase só dezenas acima de 31, que não cabem em uma data. Nos sorteios assim houve menos ganhadores por real apostado.',
  },
  {
    key: 'quentes',
    name: 'Mais sorteadas',
    why: 'Sorteada entre as 20 dezenas que mais saíram no histórico. Sair mais no passado não faz sair de novo.',
  },
  {
    key: 'atrasadas',
    name: 'Há mais tempo sem sair',
    why: 'Sorteada entre as 20 dezenas que estão há mais concursos sem sair. Nenhuma delas fica "devendo".',
  },
] as const;

export type Style = (typeof STYLES)[number]['key'];

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** `n` itens de `pool`, sem repetir. */
function take(pool: number[], n: number, rng: () => number): number[] {
  const left = [...pool];
  return Array.from({ length: n }, () => left.splice(Math.floor(rng() * left.length), 1)[0]);
}

/** Jogo de `size` dezenas (6 a 20), em ordem crescente. */
export function surprise(draws: Draw[], style: Style, size: number, rng: () => number = Math.random): number[] {
  let nums: number[];
  if (style === 'calma') {
    const low = Math.floor(rng() * (Math.floor(size / 6) + 1));
    nums = [...take(range(1, 31), low, rng), ...take(range(32, 60), size - low, rng)];
  } else {
    const score = style === 'quentes' ? frequency(draws) : delay(draws);
    // empates em ordem sorteada, para o corte não favorecer as dezenas pequenas
    const top = take(range(1, 60), 60, rng)
      .sort((a, b) => score[b] - score[a])
      .slice(0, 20);
    nums = take(top, size, rng);
  }
  return nums.sort((a, b) => a - b);
}
