import { h, ink, twoDigits } from './dom.ts';

/** Sorteio repetível: a mesma semente dá sempre o mesmo traço. */
function seeded(seed: number): () => number {
  let a = Math.imul(seed + 1, 0x9e3779b1);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIN_STROKES = 2;
const MAX_STROKES = 13;

/** Riscos de caneta em um campo de 100 x 60. Sempre iguais para a mesma dezena; density de 0 a 1. */
export function strokePath(n: number, density: number): string {
  const d = Math.min(1, Math.max(0, density || 0));
  const count = MIN_STROKES + Math.round(d * (MAX_STROKES - MIN_STROKES));
  const rnd = seeded(n);
  const around = (center: number, spread: number): number => center + (rnd() - 0.5) * spread;
  const lean = around(17, 8);
  const pitch = (88 - lean) / count;
  let path = '';
  for (let i = 0; i < count; i++) {
    const x = 6 + pitch * (i + 0.5);
    const foot = around(x, pitch * 0.7);
    const top = around(x + lean, pitch * 0.7);
    path +=
      `M${foot.toFixed(1)} ${around(52, 11).toFixed(1)}` +
      `Q${around((foot + top) / 2, 9).toFixed(1)} ${around(30, 10).toFixed(1)} ` +
      `${top.toFixed(1)} ${around(8, 11).toFixed(1)}`;
  }
  return path;
}

/** Contagem à mão: um risco a cada 10 de largura, altura 40. Com `fives`, o quinto risco corta os quatro. */
export function tallyPath(seed: number, count: number, fives = false): string {
  const rnd = seeded(seed + 100);
  const around = (center: number, spread: number): number => center + (rnd() - 0.5) * spread;
  let path = '';
  for (let i = 0; i < count; i++) {
    const x = i * 10 + 4;
    path +=
      fives && i % 5 === 4
        ? `M${around(x - 43, 3).toFixed(1)} ${around(31, 5).toFixed(1)}L${around(x, 3).toFixed(1)} ${around(9, 5).toFixed(1)}`
        : `M${around(x - 1, 2.5).toFixed(1)} ${around(36, 5).toFixed(1)}L${around(x + 1, 2.5).toFixed(1)} ${around(4, 5).toFixed(1)}`;
  }
  return path;
}

/** Volta de caneta que não fecha direito, no mesmo campo de 100 x 60. */
function ringPath(n: number): string {
  const rnd = seeded(n + 500);
  const j = (v: number): string => (v + (rnd() - 0.5) * 7).toFixed(1);
  return (
    `M${j(66)} ${j(3)}C${j(20)} ${j(-7)} ${j(-7)} ${j(14)} ${j(-3)} ${j(34)}` +
    `C${j(2)} ${j(68)} ${j(98)} ${j(70)} ${j(103)} ${j(32)}C${j(106)} ${j(6)} ${j(70)} ${j(-4)} ${j(40)} ${j(6)}`
  );
}

export type VolanteOptions = {
  /** índice = dezena, de 0 a 1; sem isto, só as dezenas marcadas são riscadas */
  density?: number[];
  selected?: Set<number>;
  /** sem isto, o volante é só leitura */
  onToggle?: (n: number) => void;
  label: (n: number) => string;
};

/** Para onde a tecla leva, dado o número de colunas visíveis; null = tecla sem uso. */
function nextNumber(key: string, n: number, columns: number): number | null {
  const target = {
    ArrowRight: n + 1,
    ArrowLeft: n - 1,
    ArrowDown: n + columns,
    ArrowUp: n - columns,
    Home: 1,
    End: 60,
  }[key];
  if (target === undefined) return null;
  return target >= 1 && target <= 60 ? target : n;
}

/** Com onToggle, quem chama dá a `el` role="group" e um aria-label.
 * Pode ser chamada de novo no mesmo elemento: o foco do teclado continua na mesma dezena. */
export function renderVolante(el: HTMLElement, o: VolanteOptions): void {
  const { density, selected = new Set<number>(), onToggle, label } = o;
  const hadFocus = el.contains(document.activeElement);
  const last = Number(el.querySelector<HTMLElement>('[data-n][tabindex="0"]')?.dataset.n);
  const entry = last || [...selected][0] || 1;
  const grid = h('div', onToggle ? { class: 'volante' } : { class: 'volante', role: 'list' });
  const cells: HTMLElement[] = [];

  for (let n = 1; n <= 60; n++) {
    const on = selected.has(n);
    const cell = onToggle
      ? h('button', {
          type: 'button',
          'aria-pressed': String(on),
          'aria-label': label(n),
          tabindex: n === entry ? '0' : '-1',
        })
      : h('div', { role: 'listitem' }, h('span', { class: 'sr' }, label(n)));
    cell.classList.add('cell');
    cell.classList.toggle('on', on);
    cell.dataset.n = String(n);
    cell.append(h('span', { class: 'num', 'aria-hidden': 'true' }, twoDigits(n)));
    const field = h('span', { class: 'field' });
    if (density) field.append(ink('pen', 100, 60, strokePath(n, density[n])));
    else if (on) field.append(ink('pen', 100, 60, strokePath(n, 0.6)));
    cell.append(field);
    if (density && on) cell.append(ink('ring', 100, 60, ringPath(n)));
    if (onToggle) cell.addEventListener('click', () => onToggle(n));
    cells.push(cell);
  }
  grid.append(...cells);

  if (onToggle) {
    grid.addEventListener('focusin', (e) => {
      const cell = (e.target as HTMLElement).closest<HTMLElement>('.cell');
      if (cell) for (const c of cells) c.tabIndex = c === cell ? 0 : -1;
    });
    grid.addEventListener('keydown', (e) => {
      const n = cells.indexOf(e.target as HTMLElement) + 1;
      if (n === 0 || e.ctrlKey || e.metaKey || e.altKey) return;
      const columns = cells.filter((c) => c.offsetTop === cells[0].offsetTop).length;
      const next = nextNumber(e.key, n, columns);
      if (next === null) return;
      e.preventDefault();
      cells[next - 1].focus();
    });
  }

  el.replaceChildren(grid);
  if (hadFocus && onToggle) cells[entry - 1].focus({ preventScroll: true });
}
