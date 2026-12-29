import { decodeShare } from '../core/store.ts';
import type { Draw } from '../core/types.ts';
import { renderBolao, renderReceipt } from './bolao.ts';
import { renderData } from './data.ts';
import { h, ink } from './dom.ts';
import { renderGame } from './game.ts';
import { strokePath } from './volante.ts';

/** `draws` é null quando o histórico não carregou: a tela decide o que ainda dá para fazer sem ele. */
export type View = (el: HTMLElement, draws: Draw[] | null, pending?: number[]) => void;

/** Jogo levado de "Meu jogo", à espera da aba Bolão. */
let pending: number[] | undefined;

const gameView: View = (el, draws) =>
  renderGame(el, draws ?? [], (nums) => {
    pending = nums;
    location.hash = 'bolao';
  });

const dataView: View = (el, draws) => {
  if (draws) return renderData(el, draws);
  const retry = h('button', { type: 'button', class: 'switch' }, 'Tentar de novo');
  retry.addEventListener('click', () => location.reload());
  el.replaceChildren(
    h('h1', {}, 'Os sorteios não carregaram.'),
    h('p', { class: 'message' }, 'Confira sua conexão. Sem o histórico, não há números para mostrar aqui.'),
    retry,
  );
};

/** Cada aba é desenhada na primeira visita e depois só escondida, para não perder o que a pessoa preencheu. */
const TABS: { id: string; label: string; view: View }[] = [
  { id: 'dados', label: 'Dados', view: dataView },
  { id: 'jogo', label: 'Meu jogo', view: gameView },
  { id: 'bolao', label: 'Bolão', view: renderBolao },
];

/** Link de leitura (#b=...): redesenhado a cada mudança do link. */
const sharedView: View = (el, draws) =>
  renderReceipt(el, decodeShare(location.hash.slice('#b='.length)), draws);

async function loadDraws(): Promise<Draw[] | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data/draws.json`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const draws: unknown = await res.json();
    if (!Array.isArray(draws) || draws.length === 0) throw new Error('histórico vazio');
    return draws as Draw[];
  } catch (error) {
    console.error('draws.json:', error);
    return null;
  }
}

export async function startApp(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) throw new Error('falta #app na página');

  const links = TABS.map(({ id, label }, i) =>
    h(
      'a',
      { href: `#${id}` },
      h('span', { class: 'box' }, ink('pen', 100, 60, strokePath(70 + i, 0.55))),
      label,
    ),
  );
  const main = h('main', {}, h('p', { class: 'message' }, 'Carregando os sorteios…'));
  app.replaceChildren(
    h(
      'header',
      { class: 'top' },
      h('a', { href: '#dados', class: 'brand' }, 'Bolão Mega Sena'),
      h('nav', { 'aria-label': 'Partes do site' }, ...links),
    ),
    main,
    h(
      'footer',
      {},
      h('p', {}, 'Este site não é da Caixa, não vende apostas nem cotas. Para maiores de 18 anos.'),
    ),
  );

  const draws = await loadDraws();
  const panels = new Map<string, HTMLElement>();

  const go = (): void => {
    const shared = location.hash.startsWith('#b=');
    const tab = TABS.find((t) => `#${t.id}` === location.hash) ?? TABS[0];
    const id = shared ? 'b' : tab.id;

    let panel = panels.get(id);
    // um jogo novo redesenha o Bolão, que o recebe em `pending`
    const incoming = id === 'bolao' ? pending : undefined;
    if (!panel || shared || incoming) {
      panel?.remove();
      panel = h('div', { class: `panel panel-${id}` });
      panels.set(id, panel);
      main.append(panel);
      (shared ? sharedView : tab.view)(panel, draws, incoming);
      if (incoming) pending = undefined;
    }
    for (const [key, el] of panels) el.hidden = key !== id;
    TABS.forEach((t, i) => {
      if (!shared && t === tab) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    });
    document.title = `${shared ? 'Bolão compartilhado' : tab.label} | Bolão Mega Sena`;
    scrollTo(0, 0);
  };

  main.replaceChildren();
  addEventListener('hashchange', go);
  go();
}
