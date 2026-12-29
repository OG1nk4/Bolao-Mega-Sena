import { TOTAL_COMBINATIONS, priceCents } from '../core/games.ts';
import { lowCount, pastHits, popularity } from '../core/stats.ts';
import type { Bucket } from '../core/stats.ts';
import { STYLES, surprise } from '../core/surprise.ts';
import type { Draw } from '../core/types.ts';
import { BUCKET_LABEL, reais } from './data.ts';
import { fmt, h, twoDigits } from './dom.ts';
import { renderVolante } from './volante.ts';

const MIN = 6;
const MAX = 20;

/** O X de "1 em X" para a sena, em um jogo de 6 a 20 dezenas. */
export function oneIn(size: number): number {
  const sextets = priceCents(size) / priceCents(MIN);
  return Math.round(TOTAL_COMBINATIONS / sextets);
}

/** Pelo menos 5 em cada 6 dezenas vão até 31. */
export function splitsMore(nums: number[]): boolean {
  return lowCount(nums) * 6 >= nums.length * 5;
}

/** Grupo de `popularity`: o de sorteios com proporção de dezenas até 31 próxima da do jogo. */
export function bucketKey(nums: number[]): Bucket['key'] {
  const perSix = splitsMore(nums)
    ? 5
    : Math.min(4, Math.round((lowCount(nums) * 6) / nums.length));
  return perSix >= 5 ? '5-6' : perSix <= 1 ? '0-1' : (String(perSix) as Bucket['key']);
}

export const money = (cents: number): string => `R$\u00a0${fmt(cents / 100, 2)}`;

export function facts(rows: [string, string][]): HTMLElement {
  return h('dl', { class: 'facts' }, ...rows.map(([name, value]) => h('div', {}, h('dt', {}, name), h('dd', {}, value))));
}

function history(nums: number[], draws: Draw[], buckets: Bucket[], known: number): HTMLElement[] {
  if (draws.length === 0) {
    return [
      h(
        'p',
        { class: 'fine' },
        'O histórico não carregou. Preço e chance valem do mesmo jeito; para comparar com os sorteios passados, recarregue a página.',
      ),
    ];
  }
  const key = bucketKey(nums);
  const bucket = buckets.find((b) => b.key === key)!;
  const empty = bucket.draws === 0;
  const prize = empty
    ? 'sem dados'
    : bucket.avgQuinaPrize === null
      ? 'ninguém acertou'
      : reais(bucket.avgQuinaPrize);
  const past = pastHits(nums, draws);

  return [
    h(
      'section',
      {},
      h('h2', {}, `Sorteios com ${BUCKET_LABEL[key]}`),
      h(
        'p',
        {},
        nums.length > MIN
          ? `Seu jogo tem ${lowCount(nums)} das ${nums.length} dezenas até 31. Este é o grupo de sorteios de proporção próxima.`
          : 'É o grupo de sorteios com a mesma quantidade de dezenas até 31 que o seu jogo.',
      ),
      facts([
        ['Sorteios no grupo', empty ? 'sem dados' : fmt(bucket.draws)],
        ['Ganhadores da quina por R$ 1 milhão apostado', empty ? 'sem dados' : fmt(bucket.quinaPerMillion, 2)],
        ['Prêmio médio da quina por concurso', prize],
      ]),
      h(
        'p',
        { class: 'fine' },
        `Conta só os ${fmt(known)} concursos com arrecadação conhecida, de ${fmt(draws.length)}. Os prêmios não foram corrigidos pela inflação, e o preço da aposta mudou ao longo dos anos. Isto mede os sorteios passados, não o seu jogo, e não aumenta a chance de ganhar.`,
      ),
    ),
    h(
      'section',
      {},
      h('h2', {}, 'Se você tivesse jogado sempre'),
      h('p', {}, `Este mesmo jogo, nos ${fmt(draws.length)} concursos do histórico:`),
      facts([
        ['Sena', fmt(past.sena)],
        ['Quina', fmt(past.quina)],
        ['Quadra', fmt(past.quadra)],
      ]),
      h('p', { class: 'fine' }, 'Cada concurso conta uma vez, pela maior faixa. O passado não muda o próximo sorteio.'),
    ),
  ];
}

export function renderGame(el: HTMLElement, draws: Draw[], onAddToBolao: (nums: number[]) => void): void {
  const selected = new Set<number>();
  const buckets = popularity(draws);
  const known = draws.filter((d) => d.revenue !== null).length;

  const grid = h('div', { class: 'grid', role: 'group', 'aria-label': 'Marque de 6 a 20 dezenas' });
  const count = h('span', { class: 'mono' });
  const readout = h('dl', { class: 'readout' });
  const notice = h('p', { class: 'notice', role: 'status' });
  const clear = h('button', { type: 'button', class: 'switch' }, 'Limpar');
  const result = h('div', { class: 'result' });
  const add = h('button', { type: 'button', class: 'action' }, 'Levar para o bolão');
  const lucky = h('button', { type: 'button', class: 'action lucky' }, 'Surpresinha');
  const told = h('div', { class: 'told', role: 'status' });
  let turn = 0;

  const sorted = (): number[] => [...selected].sort((a, b) => a - b);

  const update = (): void => {
    const nums = sorted();
    const ready = nums.length >= MIN;
    const missing = MIN - nums.length;

    renderVolante(grid, {
      selected,
      onToggle: toggle,
      label: (n) => `Dezena ${twoDigits(n)}`,
    });

    count.textContent = nums.length === 1 ? '1 marcada' : `${nums.length} marcadas`;
    readout.replaceChildren(
      ...(
        [
          ['Preço', ready ? money(priceCents(nums.length)) : '—'],
          ['Chance de sena', ready ? `1 em ${fmt(oneIn(nums.length))}` : '—'],
          ['Até 31', nums.length ? `${lowCount(nums)} de ${nums.length}` : '—'],
        ] as [string, string][]
      ).map(([name, value]) => h('div', {}, h('dt', {}, name), h('dd', {}, value))),
    );
    clear.hidden = nums.length === 0;
    add.disabled = !ready;

    if (!ready) {
      result.replaceChildren(
        h('p', {}, `Marque mais ${missing} ${missing === 1 ? 'dezena' : 'dezenas'} para ver o jogo.`),
      );
      return;
    }
    result.replaceChildren(
      ...(splitsMore(nums)
        ? [
            h(
              'div',
              { class: 'verdict' },
              h('p', { class: 'stamp' }, 'Tende a dividir com mais gente'),
              h(
                'p',
                {},
                'Quase todas as suas dezenas cabem em uma data, e é provável que muita gente jogue assim. Isso não muda a chance de ganhar, só com quantas pessoas o prêmio tende a ser dividido.',
              ),
            ),
          ]
        : []),
      ...history(nums, draws, buckets, known),
    );
  };

  function toggle(n: number): void {
    notice.textContent = '';
    told.replaceChildren();
    if (selected.has(n)) selected.delete(n);
    else if (selected.size < MAX) selected.add(n);
    else {
      notice.textContent = `A ${twoDigits(n)} não entrou: ${MAX} dezenas é o máximo. Desmarque uma para trocar.`;
      return;
    }
    update();
  }

  clear.addEventListener('click', () => {
    selected.clear();
    notice.textContent = '';
    told.replaceChildren();
    update();
    grid.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  });
  // cada toque usa o jeito seguinte e mantém a quantidade de dezenas já marcada
  lucky.addEventListener('click', () => {
    const style = STYLES[turn++ % STYLES.length];
    const nums = surprise(draws, style.key, Math.max(MIN, selected.size));
    selected.clear();
    for (const n of nums) selected.add(n);
    notice.textContent = '';
    told.replaceChildren(
      h('p', {}, h('strong', {}, style.name), `: ${nums.map(twoDigits).join(' ')}`),
      h('p', { class: 'fine' }, `${style.why} A chance de sena é a mesma de qualquer outro jogo.`),
    );
    update();
  });
  add.addEventListener('click', () => onAddToBolao(sorted()));

  el.replaceChildren(
    h(
      'div',
      { class: 'game' },
      h(
        'div',
        { class: 'words' },
        h('h1', {}, 'Meu jogo'),
        h('p', {}, `Marque de ${MIN} a ${MAX} dezenas e veja quanto custa, qual a chance e como jogos parecidos se saíram.`),
      ),
      h(
        'div',
        { class: 'board' },
        // sem histórico não há dados para montar o jogo
        draws.length ? lucky : null,
        draws.length ? told : null,
        h('div', { class: 'slip' }, h('p', { class: 'slip-head' }, h('span', {}, 'Seu volante'), count), grid, notice, readout),
        clear,
      ),
      h('div', { class: 'side' }, result, add),
    ),
  );
  update();
}
