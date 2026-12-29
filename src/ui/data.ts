import { delay, frequency, parity, popularity } from '../core/stats.ts';
import type { Bucket } from '../core/stats.ts';
import type { Draw } from '../core/types.ts';
import { fmt, fmtDate, h, ink, twoDigits } from './dom.ts';
import { renderVolante, strokePath, tallyPath } from './volante.ts';

const NUMBERS = Array.from({ length: 60 }, (_, i) => i + 1);

const times = (n: number): string => (n === 1 ? '1 vez' : `${fmt(n)} vezes`);
const contests = (n: number): string => (n === 1 ? '1 concurso' : `${fmt(n)} concursos`);
const lastSeen = (n: number): string => (n === 0 ? 'saiu no último' : `${contests(n)} sem sair`);
const signed = (n: number): string => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '0');
export const reais = (cents: number): string => `R$\u00a0${fmt(cents / 100)}`;
const percent = (part: number, whole: number): string => `${fmt((part / whole) * 100, 1)}%`;
/** "A 10" ou "A 10 e a 53" */
const dezenas = (ns: number[]): string => `A ${ns.map(twoDigits).join(' e a ')}`;

function choose(n: number, k: number): number {
  let total = 1;
  for (let i = 1; i <= k; i++) total = (total * (n - k + i)) / i;
  return total;
}

function table(caption: string, head: string[], rows: string[][]): HTMLElement {
  return h(
    'div',
    { class: 'table', role: 'region', 'aria-label': caption, tabindex: '0' },
    h(
      'table',
      {},
      h('caption', {}, caption),
      h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))),
      h(
        'tbody',
        {},
        ...rows.map(([first, ...rest]) =>
          h('tr', {}, h('th', { scope: 'row' }, first), ...rest.map((t) => h('td', {}, t))),
        ),
      ),
    ),
  );
}

/** Mostra um dos dois; o botão diz o que aparece ao apertar. */
function switchable(chart: HTMLElement, asTable: HTMLElement, what: string): HTMLElement {
  asTable.hidden = true;
  const button = h('button', { type: 'button', class: 'switch' });
  const sync = (): void => {
    const next = asTable.hidden ? 'Ver tabela' : 'Ver gráfico';
    button.textContent = next;
    button.setAttribute('aria-label', `${next}: ${what}`);
  };
  button.addEventListener('click', () => {
    asTable.hidden = !asTable.hidden;
    chart.hidden = !asTable.hidden;
    sync();
  });
  sync();
  return h('div', { class: 'figure' }, chart, asTable, button);
}

type Row = { label: string; strokes: number; value: string; note?: string; strong?: boolean };

/** Linhas de riscos contados à mão. `key` diz quanto vale um risco. */
function tally(rows: Row[], key: string, fives = false): HTMLElement {
  const width = Math.max(1, ...rows.map((r) => r.strokes)) * 10;
  return h(
    'div',
    { class: 'tally' },
    h(
      'ul',
      {},
      ...rows.map((r, i) =>
        h(
          'li',
          r.strong ? { class: 'strong' } : {},
          h('span', { class: 'what' }, r.label),
          ink('strokes', width, 40, tallyPath(i, r.strokes, fives)),
          h('span', { class: 'value' }, r.value),
          r.note ? h('span', { class: 'note' }, r.note) : null,
        ),
      ),
    ),
    h('p', { class: 'key' }, key),
  );
}

function section(title: string, text: string[], figure: HTMLElement, cls = ''): HTMLElement {
  return h(
    'section',
    { class: `strip ${cls}` },
    h('div', { class: 'words' }, h('h2', {}, title), ...text.map((t) => h('p', {}, t))),
    figure,
  );
}

function slip(draws: Draw[], freq: number[], since: number[], expected: number): HTMLElement {
  const counts = freq.slice(1);
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  const density = freq.map((f) => (max > min ? (f - min) / (max - min) : 0.5));

  const grid = h('div', { class: 'grid', role: 'group', 'aria-label': 'Dezenas de 01 a 60' });
  const readout = h('dl', { class: 'readout' });
  let picked = counts.indexOf(max) + 1;

  const show = (n: number): void => {
    const field = (name: string, value: string): HTMLElement =>
      h('div', {}, h('dt', {}, name), h('dd', {}, value));
    readout.replaceChildren(
      field('Dezena', twoDigits(n)),
      field('Saiu', times(freq[n])),
      field('Diferença do acaso', signed(Math.round(freq[n] - expected))),
      field('Atraso', since[n] === 0 ? 'saiu no último' : contests(since[n])),
    );
  };
  const draw = (): void =>
    renderVolante(grid, {
      density,
      selected: new Set([picked]),
      onToggle: (n) => {
        picked = n;
        draw();
        show(n);
      },
      label: (n) => `${twoDigits(n)}: saiu ${times(freq[n])}, ${lastSeen(since[n])}`,
    });
  const under = (e: Event): void => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
    if (cell) show(Number(cell.dataset.n));
  };
  grid.addEventListener('pointerover', under);
  grid.addEventListener('focusin', under);
  grid.addEventListener('pointerleave', () => show(picked));
  draw();
  show(picked);

  const sample = (value: number, text: string): HTMLElement => {
    const d = max > min ? (value - min) / (max - min) : 0.5;
    return h('li', {}, ink('pen', 100, 60, strokePath(61, d)), h('span', {}, text));
  };

  return h(
    'div',
    { class: 'slip' },
    h(
      'p',
      { class: 'slip-head' },
      h('span', {}, 'Frequência das 60 dezenas'),
      h('span', { class: 'mono' }, `${draws[0].n} a ${draws[draws.length - 1].n}`),
    ),
    grid,
    readout,
    h(
      'ul',
      { class: 'legend', 'aria-label': 'Quanto mais riscada, mais vezes saiu' },
      sample(min, fmt(min)),
      sample(expected, `${fmt(expected)} (acaso)`),
      sample(max, fmt(max)),
    ),
  );
}

function delayChart(since: number[]): HTMLElement {
  const top = Math.max(1, ...since);
  const late = [...NUMBERS].sort((a, b) => since[b] - since[a] || a - b).slice(0, 3);
  const readout = h('p', { class: 'key', 'aria-hidden': 'true' });
  const rest = 'Toque em um risco, ou passe o mouse, para ler a dezena.';
  readout.textContent = rest;

  const bars = h(
    'ol',
    { class: 'delays' },
    ...NUMBERS.map((n) => {
      const li = h(
        'li',
        { 'data-n': String(n) },
        h('span', { class: 'sr' }, `${twoDigits(n)}: ${lastSeen(since[n])}`),
        late.includes(n) ? h('span', { class: 'tip', 'aria-hidden': 'true' }, twoDigits(n)) : null,
        ink('strokes', 10, 40, `M${4 + (n % 3)} 40L${4 + ((n * 7) % 4)} 0`),
      );
      li.style.setProperty('--h', String(since[n] / top));
      if (n === late[0]) li.classList.add('strong');
      return li;
    }),
  );
  bars.addEventListener('pointerover', (e) => {
    const n = Number((e.target as HTMLElement).closest<HTMLElement>('[data-n]')?.dataset.n);
    if (n) readout.textContent = `${twoDigits(n)}: ${lastSeen(since[n])}`;
  });
  // no toque, pointerleave vem logo depois do dedo sair: a leitura precisa ficar
  bars.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') readout.textContent = rest;
  });

  return h(
    'div',
    {},
    bars,
    h(
      'p',
      { class: 'axis', 'aria-hidden': 'true' },
      ...[1, 15, 30, 45, 60].map((n) => {
        const mark = h('span', {}, twoDigits(n));
        mark.style.left = `${((n - 0.5) / 60) * 100}%`;
        return mark;
      }),
    ),
    readout,
  );
}

export const BUCKET_LABEL: Record<Bucket['key'], string> = {
  '0-1': '0 ou 1 até 31',
  '2': '2 até 31',
  '3': '3 até 31',
  '4': '4 até 31',
  '5-6': '5 ou 6 até 31',
};

function sharing(draws: Draw[]): HTMLElement {
  const buckets = popularity(draws);
  const known = draws.filter((d) => d.revenue !== null).length;
  const few = buckets[0];
  const many = buckets[buckets.length - 1];
  const prize = (b: Bucket): string =>
    b.draws === 0 ? 'sem dados' : b.avgQuinaPrize === null ? 'ninguém acertou' : reais(b.avgQuinaPrize);
  const rate = (b: Bucket): string => (b.draws === 0 ? 'sem dados' : fmt(b.quinaPerMillion, 2));

  const text =
    few.draws > 0 && many.draws > 0
      ? [
          `Quando 5 ou 6 das dezenas sorteadas iam até 31, houve ${rate(many)} ganhadores da quina a cada R$\u00a01\u00a0milhão apostado. Quando só 0 ou 1 ia até 31, houve ${rate(few)}.`,
          'Até 31 é o que cabe em uma data. Uma explicação provável é gente apostando em aniversário.',
        ]
      : ['Ainda não há sorteios suficientes para comparar os dois extremos.'];

  const chart = tally(
    buckets.map((b) => ({
      label: BUCKET_LABEL[b.key],
      strokes: Math.round(b.quinaPerMillion * 10),
      value: rate(b),
      note: b.draws === 0 ? undefined : `prêmio médio por concurso ${prize(b)}`,
      strong: b === many,
    })),
    'Ganhadores da quina por R$ 1 milhão apostado. Cada risco vale 0,1.',
  );
  const asTable = table(
    'Quina conforme as dezenas até 31 sorteadas',
    ['Dezenas até 31', 'Sorteios', 'Ganhadores por R$ 1 mi', 'Prêmio médio por concurso'],
    buckets.map((b) => [b.key.replace('-', ' ou '), fmt(b.draws), rate(b), prize(b)]),
  );
  const figure = switchable(chart, asTable, 'divisão do prêmio');
  figure.append(
    h(
      'p',
      { class: 'fine' },
      `Conta só os ${fmt(known)} concursos com arrecadação conhecida, de ${fmt(draws.length)}. Os prêmios não foram corrigidos pela inflação, e o preço da aposta mudou ao longo dos anos. Isto mede sorteios passados e não aumenta a chance de ninguém.`,
    ),
  );
  return section('Vai dividir com muita gente?', text, figure, 'sharing');
}

function delays(since: number[]): HTMLElement {
  const top = Math.max(...since.slice(1));
  const late = NUMBERS.filter((n) => since[n] === top);
  return section(
    `${dezenas(late)} não ${late.length > 1 ? 'saem' : 'sai'} há ${contests(top)}.`,
    [
      'Isso não aumenta a chance de sair. No próximo sorteio, toda dezena tem a mesma: 1\u00a0em\u00a010.',
      'Pelo acaso, uma dezena espera em média 9 concursos entre uma saída e outra.',
    ],
    switchable(
      delayChart(since),
      table(
        'Concursos sem sair',
        ['Dezena', 'Concursos'],
        [...NUMBERS].sort((a, b) => since[b] - since[a] || a - b).map((n) => [twoDigits(n), fmt(since[n])]),
      ),
      'atrasos',
    ),
  );
}

function evens(draws: Draw[]): HTMLElement {
  const count = parity(draws);
  const chance = count.map((_, k) => (choose(30, k) * choose(30, 6 - k)) / choose(60, 6));
  const expected = chance.map((p) => p * draws.length);
  const label = (k: number): string => `${k} ${k === 1 ? 'par' : 'pares'}`;
  return section(
    `Três pares e três ímpares: ${times(count[3])}.`,
    [
      `São ${percent(count[3], draws.length)} dos sorteios. O acaso daria ${fmt(chance[3] * 100, 1)}%, porque há mais jogos possíveis com essa mistura.`,
      'Um jogo só de pares tem a mesma chance de qualquer outro jogo.',
    ],
    switchable(
      tally(
        count.map((c, k) => ({
          label: label(k),
          strokes: c === 0 ? 0 : Math.max(1, Math.round(c / 25)),
          value: fmt(c),
          note: `acaso ${fmt(expected[k])}`,
        })),
        'Sorteios por quantidade de dezenas pares. Cada risco vale cerca de 25 sorteios.',
        true,
      ),
      table(
        'Dezenas pares em cada sorteio',
        ['Pares', 'Sorteios', 'O acaso daria'],
        count.map((c, k) => [String(k), fmt(c), fmt(expected[k])]),
      ),
      'pares e ímpares',
    ),
  );
}

function lowHigh(freq: number[]): HTMLElement {
  const sum = (from: number, to: number): number => freq.slice(from, to + 1).reduce((a, b) => a + b, 0);
  const low = sum(1, 31);
  const high = sum(32, 60);
  const total = low + high;
  const rows = [
    { label: '01 a 31', count: low, share: 31 / 60 },
    { label: '32 a 60', count: high, share: 29 / 60 },
  ];
  return section(
    `Até 31: ${fmt(low)}. Acima: ${fmt(high)}.`,
    [
      `As dezenas de 01 a 31 são ${percent(low, total)} de tudo o que saiu. Como são 31 das 60, o acaso daria ${percent(31, 60)}.`,
      'A faixa de baixo tem duas dezenas a mais, por isso o esperado é que saia na frente.',
      'O passado não muda a chance do próximo sorteio.',
    ],
    switchable(
      tally(
        rows.map((r) => ({
          label: r.label,
          strokes: Math.round(r.count / 250),
          value: fmt(r.count),
          note: `acaso ${fmt(r.share * total)}`,
        })),
        'Dezenas sorteadas em cada faixa. Cada risco vale cerca de 250.',
        true,
      ),
      table(
        'Dezenas sorteadas por faixa',
        ['Faixa', 'Dezenas', 'O acaso daria'],
        rows.map((r) => [r.label, fmt(r.count), fmt(r.share * total)]),
      ),
      'dezenas até 31 e acima de 31',
    ),
  );
}

/** Dias desde uma data AAAA-MM-DD, no fuso de quem lê. */
function daysSince(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 864e5);
}

const STALE_DAYS = 7;

export function renderData(el: HTMLElement, draws: Draw[]): void {
  if (draws.length === 0) {
    el.replaceChildren(h('p', { class: 'message' }, 'Ainda não há sorteios para mostrar.'));
    return;
  }
  const freq = frequency(draws);
  const since = delay(draws);
  const expected = draws.length / 10;
  const max = Math.max(...freq.slice(1));
  const most = NUMBERS.filter((n) => freq[n] === max);
  const last = draws[draws.length - 1];
  const age = daysSince(last.date);

  const freqTable = table(
    'Vezes que cada dezena saiu',
    ['Dezena', 'Saiu', 'Diferença do acaso'],
    [...NUMBERS]
      .sort((a, b) => freq[b] - freq[a] || a - b)
      .map((n) => [twoDigits(n), fmt(freq[n]), signed(Math.round(freq[n] - expected))]),
  );

  el.replaceChildren(
    h(
      'p',
      { class: 'updated' },
      `Atualizado até o concurso ${last.n} (${fmtDate(last.date)})`,
      age > STALE_DAYS
        ? h('strong', {}, ` Faz ${age} dias. Pode faltar resultado mais novo.`)
        : null,
    ),
    h(
      'section',
      { class: 'opening' },
      h(
        'div',
        { class: 'words' },
        h(
          'h1',
          {},
          `${dezenas(most)} ${most.length > 1 ? 'saíram' : 'saiu'} `,
          h('mark', {}, times(max)),
          '. ',
          h('span', { class: 'line' }, `O acaso daria ${fmt(expected)}.`),
        ),
        h(
          'p',
          {},
          `Em ${fmt(draws.length)} sorteios, cada dezena sairia cerca de ${fmt(expected)} vezes. Quanto mais riscado o campo, mais vezes a dezena saiu.`,
        ),
        h(
          'p',
          {},
          `O risco exagera de propósito: o campo mais vazio já saiu ${times(Math.min(...freq.slice(1)))}.`,
        ),
        h(
          'p',
          { class: 'warning' },
          'O passado não muda o próximo sorteio. Cada dezena entra nele com a mesma chance.',
        ),
      ),
      switchable(slip(draws, freq, since, expected), freqTable, 'frequência das dezenas'),
    ),
    sharing(draws),
    delays(since),
    evens(draws),
    lowHigh(freq),
    h(
      'p',
      { class: 'source' },
      'Fonte: resultados das Loterias Caixa, concursos ',
      h('span', { class: 'mono' }, `${draws[0].n} a ${last.n}`),
      ', obtidos quase todos pela loteriascaixa-api, uma cópia pública não oficial dos dados da Caixa. Uma amostra de 5 concursos foi conferida com a Caixa.',
    ),
  );
}
