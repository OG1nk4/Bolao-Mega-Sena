/** Telas que deslizam para o lado, com um leve esmaecimento. */

const running = new WeakMap<HTMLElement, () => void>();

/** As posições por onde a troca passa, da tela de saída à de chegada. */
export function path(from: number, to: number): number[] {
  const step = to > from ? 1 : -1;
  return Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + i * step);
}

export const canMove = (host: HTMLElement): boolean =>
  host.offsetParent !== null &&
  typeof host.animate === 'function' &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Encerra na hora a troca em andamento em `host`, se houver. */
export function finish(host: HTMLElement): void {
  running.get(host)?.();
}

/**
 * Anima `strip` (filhos de `host`: a tela de saída, as puladas e a de chegada).
 * `dir` é 1 para avançar e -1 para voltar; `scrolled` é a rolagem que a tela de saída tinha.
 */
export function slide(host: HTMLElement, strip: HTMLElement[], dir: 1 | -1, scrolled: number, done: () => void): void {
  const last = strip.length - 1;
  host.classList.add('slide');
  const moves = strip.map((el, k) => {
    el.inert = k !== last;
    const y = k === 0 ? -scrolled : 0;
    const at = (position: number): string => `translate(calc((100% + var(--margem) * 2) * ${position * dir}), ${y}px)`;
    return el.animate(
      [
        { transform: at(k), opacity: k === 0 ? 1 : 0.25 },
        { transform: at(k - last), opacity: k === last ? 1 : 0.25 },
      ],
      { duration: last > 1 ? 520 : 360, easing: 'cubic-bezier(0.3, 0.6, 0.2, 1)', fill: 'both' },
    );
  });

  const end = (): void => {
    if (running.get(host) !== end) return;
    running.delete(host);
    for (const move of moves) move.cancel();
    for (const el of strip) el.inert = false;
    host.classList.remove('slide');
    done();
  };
  running.set(host, end);
  moves[last].onfinish = end;
}

/** Troca a única tela de `view`. Redesenhar a mesma tela não anima. */
export function swap(view: HTMLElement, next: HTMLElement, dir: 1 | -1): void {
  finish(view);
  const old = view.firstElementChild;
  if (!(old instanceof HTMLElement) || old.className === next.className || !canMove(view)) {
    view.replaceChildren(next);
    return;
  }
  const scrolled = scrollY;
  // a nova vem antes no documento, para as buscas dentro de `view` acharem ela
  view.prepend(next);
  scrollTo(0, 0);
  slide(view, [old, next], dir, scrolled, () => old.remove());
}
