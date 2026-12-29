import { TOTAL_COMBINATIONS, priceCents } from '../core/games.ts';
import {
  MAX_CONTEST,
  MAX_QUOTAS,
  changeBolao,
  createBolao,
  gameProblem,
  parseCount,
  personProblem,
  removeBolao,
  restoreCopy,
  sums,
} from '../core/organize.ts';
import { settle } from '../core/settle.ts';
import type { Result } from '../core/settle.ts';
import { KEY, MAX_NAME, MAX_RECEIPT, encodeShare, exportJson, loadAll } from '../core/store.ts';
import type { Bolao, Draw, Person } from '../core/types.ts';
import { fmt, fmtDate, h, twoDigits } from './dom.ts';
import { facts, money } from './game.ts';
import { swap } from './slide.ts';
import { renderVolante } from './volante.ts';

/** Acima disso, alguns aplicativos de mensagem podem cortar o link. */
const LONG_LINK = 2000;

const count = (n: number, one: string, many: string): string => `${fmt(n)} ${n === 1 ? one : many}`;
const cotas = (n: number): string => count(n, 'cota', 'cotas');
const spaced = (nums: number[]): string => [...nums].sort((a, b) => a - b).map(twoDigits).join(' ');
const titleOf = (b: Bolao): string => b.name.trim() || 'Bolão sem nome';
const personName = (p: Person, i: number): string => p.name.trim() || `Participante ${i + 1}, sem nome`;

/** O navegador pode proibir até o acesso a `localStorage`; aí toda gravação falha com aviso. */
function storage(): Storage {
  try {
    return localStorage;
  } catch {
    const blocked = (): never => {
      throw new Error('armazenamento bloqueado');
    };
    return { length: 0, clear: blocked, getItem: blocked, key: blocked, removeItem: blocked, setItem: blocked };
  }
}

function button(label: string, cls: string, onClick: () => void): HTMLButtonElement {
  const el = h('button', { type: 'button', class: cls }, label);
  el.addEventListener('click', onClick);
  return el;
}

/** Tira o foco do campo em edição, para `numberField` gravar enquanto ele ainda está na tela. */
function blurInput(): void {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
}

let fieldCount = 0;

type Field = { el: HTMLElement; input: HTMLInputElement; setError: (text: string | null) => void };

/** Campo de texto. `onInput` roda a cada tecla e devolve o erro a mostrar; o texto digitado nunca é trocado. */
function field(
  label: string,
  value: string,
  attrs: Record<string, string>,
  onInput: (text: string) => string | null,
): Field {
  const errorId = `erro-${++fieldCount}`;
  const input = h('input', { type: 'text', autocomplete: 'off', 'aria-describedby': errorId, ...attrs });
  input.value = value;
  const error = h('span', { class: 'field-error', id: errorId, role: 'alert' });
  const setError = (text: string | null): void => {
    error.textContent = text ?? '';
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };
  input.addEventListener('input', () => setError(onInput(input.value)));
  return { el: h('div', { class: 'entry' }, h('label', {}, h('span', {}, label), input), error), input, setError };
}

/**
 * Campo de número: digitar só valida; grava ao sair do campo ou com Enter, para "10" virar "5" sem passar por "1".
 * Valor inválido não é gravado e o campo continua marcado com erro.
 */
function numberField(
  label: string,
  attrs: Record<string, string>,
  max: number,
  stored: () => number,
  explain: () => string,
  save: (n: number) => string | null,
): Field {
  const f = field(label, String(stored()), { inputmode: 'numeric', ...attrs }, (text) =>
    parseCount(text, max) ? null : explain(),
  );
  const commit = (): void => {
    // a tela pode ter sido redesenhada com o campo ainda em foco
    if (!f.input.isConnected) return;
    const n = parseCount(f.input.value, max);
    f.setError(n === null ? explain() : n === stored() ? null : save(n));
  };
  f.input.addEventListener('change', commit);
  // change não dispara se o texto voltar ao de uma tentativa que falhou
  f.input.addEventListener('blur', commit);
  return f;
}

const contestError = `Escreva só o número do concurso, de 1 a ${fmt(MAX_CONTEST)}.`;
const quotasError = `Escreva um número inteiro, de 1 a ${fmt(MAX_QUOTAS)}.`;

/* ---------- resultado e contas, usados na edição e no canhoto ---------- */

let lastResult: { key: string; draws: Draw[]; result: Result } | undefined;

/** settle com memória: conferir muitas combinações demora, e os nomes não mudam a conta. */
function check(b: Bolao, draws: Draw[]): Result {
  const key = JSON.stringify([b.contest, b.games, b.people.map((p) => p.quotas)]);
  if (lastResult?.key !== key || lastResult.draws !== draws) lastResult = { key, draws, result: settle(b, draws) };
  return lastResult.result;
}

function resultView(b: Bolao, draws: Draw[] | null): HTMLElement[] {
  const p = (text: string, cls = ''): HTMLElement => h('p', cls ? { class: cls } : {}, text);

  if (!draws) return [p('Os sorteios não carregaram, então não dá para conferir. Recarregue a página para tentar de novo.', 'warning')];

  const result = check(b, draws);
  if (result.status === 'incomplete') {
    const missing = [b.people.length ? '' : 'participantes', b.games.length ? '' : 'jogos'].filter(Boolean);
    return [p(`Ainda não dá para conferir: faltam ${missing.join(' e ') || 'cotas válidas'}.`)];
  }
  if (result.status === 'pending') {
    const last = draws[draws.length - 1];
    return [
      p('Aguardando resultado', 'waiting'),
      p(`O concurso ${b.contest} não está nos dados do site, que vão até o ${last.n} (${fmtDate(last.date)}).`),
    ];
  }

  const draw = draws.find((d) => d.n === b.contest)!;
  const { t4, t5, t6 } = result.tiers;
  const blocks: HTMLElement[] = [
    p(`Concurso ${draw.n}, ${fmtDate(draw.date)}. Saíram:`),
    p(spaced(draw.nums), 'numbers'),
    h(
      'ul',
      { class: 'checked' },
      ...b.games.map((game, i) =>
        h('li', {}, h('span', { class: 'numbers' }, spaced(game)), h('span', {}, count(result.hits[i], 'acerto', 'acertos'))),
      ),
    ),
  ];
  if (t4 + t5 + t6 === 0) return [...blocks, p('Nenhum jogo fez quadra, quina ou sena. Não há prêmio para dividir.')];

  blocks.push(
    facts([
      ['Apostas com sena', fmt(t6)],
      ['Apostas com quina', fmt(t5)],
      ['Apostas com quadra', fmt(t4)],
    ]),
  );
  if (result.missingPrize) {
    return [
      ...blocks,
      p(
        'O grupo acertou uma faixa que está sem valor oficial nos dados. Por isso o site não mostra total nem divisão: a conta sairia menor que o prêmio. Confira o valor com a Caixa.',
        'warning',
      ),
    ];
  }
  return [
    ...blocks,
    facts([['Prêmio do grupo', money(result.total)]]),
    h(
      'table',
      {},
      h('caption', {}, 'Quanto cabe a cada um'),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Nome'), h('th', { scope: 'col' }, 'Cotas'), h('th', { scope: 'col' }, 'Parte'))),
      h(
        'tbody',
        {},
        ...b.people.map((person, i) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row' }, personName(person, i)),
            h('td', {}, fmt(person.quotas)),
            h('td', {}, money(result.shares[i].cents)),
          ),
        ),
      ),
    ),
    p(
      `${result.remainder > 0 ? `Sobram ${money(result.remainder)} que não dividem por igual. ` : ''}A divisão conta todas as cotas listadas, pagas ou não. Uma aposta de 7 ou mais dezenas vale por várias de 6. Confira com a Caixa antes de repassar.`,
      'fine',
    ),
  ];
}

function sumsView(b: Bolao): HTMLElement[] {
  const s = sums(b);
  const rows: [string, string][] = [
    ['Custo dos jogos', b.games.length ? money(s.cost) : '—'],
    ['Cotas', s.quotas ? `${fmt(s.quotas)} (${count(s.paid, 'paga', 'pagas')})` : '—'],
    ['Valor da cota', s.quota ? money(s.quota.each) : '—'],
    ['Chance de sena', s.unique ? `1\u00a0em\u00a0${fmt(Math.round(TOTAL_COMBINATIONS / s.unique))}` : '—'],
  ];
  const notes: string[] = [];
  if (b.games.length) notes.push(`Pelo preço atual de ${money(priceCents(6))} por combinação.`);
  if (s.quota && s.quota.surplus > 0) {
    notes.push(`Cota arredondada para cima: se todos pagarem, sobram ${money(s.quota.surplus)}.`);
  }
  if (s.sextets > s.unique) {
    notes.push(`${count(s.sextets - s.unique, 'combinação repetida', 'combinações repetidas')} entre os jogos. Repetir custa de novo e não aumenta a chance.`);
  }
  return [facts(rows), ...notes.map((text) => h('p', { class: 'fine' }, text))];
}

/* ---------- organizador ---------- */

type Organizer = { root: HTMLElement; receive: (nums: number[]) => void };

function createOrganizer(draws: Draw[] | null): Organizer {
  const status = h('div', { class: 'status', role: 'status' });
  const tray = h('div', { class: 'tray' });
  const view = h('div', {});
  const root = h('div', { class: 'organizer' }, status, tray, view);

  /** Jogos vindos de "Meu jogo": só saem daqui quando entram em um bolão ou a pessoa descarta. */
  const waiting: number[][] = [];
  let open: { id: string; seen: () => Bolao; addGame: (nums: number[]) => boolean } | null = null;
  /** Jogo em montagem, guardado se outra aba obrigar a redesenhar a tela. */
  let picked = { id: '', nums: new Set<number>() };

  const say = (text: string, error = false, action?: HTMLElement): void => {
    status.replaceChildren(...(text ? [h('p', {}, text), ...(action ? [action] : [])] : []));
    status.classList.toggle('bad', error);
  };

  const drawTray = (): void => {
    tray.replaceChildren(
      ...waiting.map((nums) => {
        const drop = (): void => {
          waiting.splice(waiting.indexOf(nums), 1);
          drawTray();
        };
        return h(
          'div',
          { class: 'waiting-game' },
          h('p', {}, 'Jogo trazido de Meu jogo: ', h('span', { class: 'numbers' }, spaced(nums))),
          open
            ? button('Pôr neste bolão', 'action', () => {
                if (open?.addGame(nums)) drop();
              })
            : h('p', {}, 'Abra um bolão da lista ou crie um novo para pôr este jogo.'),
          button('Descartar', 'switch', drop),
        );
      }),
    );
  };

  const heading = (text: string): HTMLElement => h('h1', { tabindex: '-1' }, text);
  const goTop = (): void => {
    view.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    scrollTo(0, 0);
  };

  /* ----- lista ----- */

  const listBox = h('div', {});
  const drawList = (): void => {
    const all = loadAll(storage());
    listBox.replaceChildren(
      all.length
        ? h(
            'ul',
            { class: 'pools' },
            ...all.map((b) =>
              h(
                'li',
                {},
                h('h3', {}, button(titleOf(b), 'switch', () => showEditor(b))),
                h(
                  'p',
                  { class: 'mono' },
                  `Concurso ${b.contest} · ${count(b.people.length, 'participante', 'participantes')} · ${count(b.games.length, 'jogo', 'jogos')}`,
                ),
              ),
            ),
          )
        : h('p', {}, 'Nenhum bolão guardado neste navegador.'),
    );
    download.hidden = all.length === 0;
  };

  const download = button('Baixar cópia de todos', 'switch', () => {
    const url = URL.createObjectURL(new Blob([exportJson(loadAll(storage()))], { type: 'application/json' }));
    const now = new Date();
    const day = `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`;
    h('a', { href: url, download: `bolao-mega-${day}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    say('Cópia gerada. O arquivo tem os nomes dos participantes: guarde em lugar seu.');
  });

  const file = h('input', { type: 'file', accept: '.json,application/json', class: 'sr', tabindex: '-1', 'aria-label': 'Arquivo da cópia' });
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    const text = await chosen.text().catch(() => '');
    file.value = '';
    const done = restoreCopy(storage(), text);
    if (typeof done === 'string') return say(done, true);
    const parts = [
      done.added ? `${count(done.added, 'bolão restaurado', 'bolões restaurados')}` : '',
      done.copies ? `${count(done.copies, 'bolão entrou', 'bolões entraram')} com "(cópia)" no nome, porque o daqui está diferente` : '',
      done.same ? `${count(done.same, 'já estava', 'já estavam')} aqui` : '',
    ].filter(Boolean);
    say(parts.length ? `${parts.join('; ')}. Nada foi apagado.` : 'O arquivo não tem nenhum bolão.');
    if (!open) drawList();
  });

  // o formulário é criado uma vez: o que foi digitado continua nele ao trocar de tela
  const newName = field('Nome do bolão', '', { maxlength: String(MAX_NAME) }, () => null);
  const newContest = field('Número do concurso', '', { inputmode: 'numeric', maxlength: '5' }, (text) =>
    text === '' || parseCount(text, MAX_CONTEST) ? null : contestError,
  );
  const form = h('form', { class: 'entries', novalidate: '' }, newName.el, newContest.el, h('button', { class: 'action' }, 'Criar bolão'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const contest = parseCount(newContest.input.value, MAX_CONTEST);
    const named = newName.input.value.trim() !== '';
    newName.setError(named ? null : 'Dê um nome ao bolão.');
    newContest.setError(contest ? null : contestError);
    if (!named || !contest) return (named ? newContest : newName).input.focus();
    const change = createBolao(storage(), newName.input.value, contest);
    if (!change.ok) return say(change.error, true);
    form.reset();
    showEditor(change.bolao);
  });

  const last = draws?.[draws.length - 1];
  const listView = h(
    'div',
    {},
    h(
      'div',
      { class: 'words pool-head' },
      heading('Bolão'),
      h('p', {}, 'Organize as cotas e os jogos do seu grupo. O site não recebe dinheiro nem faz a aposta: isso continua com você.'),
    ),
    h('section', { class: 'strip' }, h('h2', {}, 'Seus bolões'), listBox),
    h(
      'section',
      { class: 'strip' },
      h(
        'div',
        { class: 'words' },
        h('h2', {}, 'Novo bolão'),
        last ? h('p', {}, `O último concurso nos dados é o ${last.n}, de ${fmtDate(last.date)}. Use o número que está no seu comprovante.`) : null,
      ),
      form,
    ),
    h(
      'section',
      { class: 'strip' },
      h(
        'div',
        { class: 'words' },
        h('h2', {}, 'Cópia de segurança'),
        h('p', {}, 'Os bolões ficam só neste navegador. Limpar os dados dele apaga tudo.'),
      ),
      h('div', { class: 'actions' }, download, button('Restaurar uma cópia', 'switch', () => file.click()), file),
    ),
  );

  function showList(): void {
    open = null;
    say('');
    drawList();
    swap(view, listView, -1);
    drawTray();
  }

  /* ----- edição ----- */

  function showEditor(start: Bolao): void {
    let b = start;
    say('');
    if (picked.id !== b.id) picked = { id: b.id, nums: new Set() };

    /** Grava uma mudança; devolve o erro, já avisado no topo. */
    const edit = (fn: (b: Bolao) => void, list?: 'people' | 'games'): string | null => {
      const change = changeBolao(storage(), b, fn, list);
      if (change.ok) {
        b = change.bolao;
        // só limpa erro: um "Desfazer" à vista não pode sumir quando o clique nele tira o foco de um campo
        if (status.classList.contains('bad')) say('');
        refresh();
        return null;
      }
      if (change.stale) reload(change.error);
      else say(change.error, true);
      return change.error;
    };

    const title = heading(titleOf(b));
    const accounts = h('div', {});
    const outcome = h('div', { class: 'outcome' });
    const cautions = h('div', {});
    const linkBox = h('div', { role: 'status' });
    // o botão nunca é recriado: sair de um campo grava no meio do clique, e o clique se perderia
    const makeLink = button('Gerar link', 'action', () => showLink());
    const share = h(
      'div',
      { class: 'share' },
      h(
        'p',
        { class: 'warning' },
        'Quem tiver o link vê os nomes, as cotas, quem pagou, os jogos e o comprovante. Não dá para cancelar um link já enviado.',
      ),
      cautions,
      makeLink,
      linkBox,
    );

    /* participantes */
    type Row = { el: HTMLElement; name: Field; due: HTMLElement; update: () => void };
    const rows: Row[] = [];
    const peopleList = h('ul', { class: 'people' });

    const makeRow = (person: Person): Row => {
      let row: Row | undefined;
      const at = (): number => (row ? rows.indexOf(row) : -1);
      const name = field('Nome', person.name, { maxlength: String(MAX_NAME) }, (text) =>
        edit((x) => void (x.people[at()].name = text), 'people'),
      );
      const quotas = numberField(
        'Cotas',
        { maxlength: '4' },
        MAX_QUOTAS,
        // antes de a linha entrar na lista, vale a própria pessoa
        () => (b.people[at()] ?? person).quotas,
        () => `${quotasError} Continua valendo ${b.people[at()].quotas}.`,
        (n) => edit((x) => void (x.people[at()].quotas = n), 'people'),
      );
      const paid = h('input', { type: 'checkbox' });
      paid.checked = person.paid;
      paid.addEventListener('change', () => {
        if (edit((x) => void (x.people[at()].paid = paid.checked), 'people')) paid.checked = !paid.checked;
      });
      const due = h('span', { class: 'mono due' });
      const remove = button('Tirar', 'switch', () => {
        const i = at();
        const gone = b.people[i];
        if (edit((x) => void x.people.splice(i, 1), 'people')) return;
        rows.splice(i, 1);
        made.el.remove();
        refresh();
        const undo = button('Desfazer', 'switch', () => {
          const problem = personProblem(b);
          if (problem) return say(problem, true);
          const to = Math.min(i, rows.length);
          if (edit((x) => void x.people.splice(to, 0, gone), 'people')) return;
          rows.splice(to, 0, made);
          peopleList.insertBefore(made.el, peopleList.children[to] ?? null);
          refresh();
          name.input.focus();
        });
        say(`${personName(gone, i)} saiu do bolão.`, false, undo);
        undo.focus({ preventScroll: true });
      });
      const made: Row = {
        el: h('li', {}, name.el, quotas.el, h('label', { class: 'paid' }, paid, 'Pagou'), due, remove),
        name,
        due,
        update: () => {
          const i = at();
          const each = sums(b).quota?.each;
          due.textContent = each ? money(each * b.people[i].quotas) : '';
          remove.setAttribute('aria-label', `Tirar ${personName(b.people[i], i)}`);
        },
      };
      row = made;
      return made;
    };
    const addRow = (person: Person): Row => {
      const row = makeRow(person);
      rows.push(row);
      peopleList.append(row.el);
      return row;
    };
    const addPerson = button('Pôr participante', 'action', () => {
      const problem = personProblem(b);
      if (problem) return say(problem, true);
      const person: Person = { name: '', quotas: 1, paid: false };
      if (edit((x) => void x.people.push(person), 'people')) return;
      const row = addRow(person);
      refresh();
      row.name.input.focus();
    });

    /* jogos */
    const gameList = h('ul', { class: 'checked' });
    const drawGames = (): void => {
      gameList.replaceChildren(
        ...b.games.map((nums, i) => {
          const remove = button('Tirar', 'switch', () => {
            if (edit((x) => void x.games.splice(i, 1), 'games')) return;
            drawGames();
            const undo = button('Desfazer', 'switch', () => {
              if (addGame(nums, i)) addPicked.focus({ preventScroll: true });
            });
            say(`O jogo ${spaced(nums)} saiu do bolão.`, false, undo);
            undo.focus({ preventScroll: true });
          });
          remove.setAttribute('aria-label', `Tirar o jogo ${spaced(nums)}`);
          return h(
            'li',
            {},
            h('span', { class: 'numbers' }, spaced(nums)),
            h('span', { class: 'mono' }, money(priceCents(nums.length))),
            remove,
          );
        }),
      );
      if (b.games.length === 0) gameList.append(h('li', {}, 'Nenhum jogo ainda.'));
    };
    const addGame = (nums: number[], at = b.games.length): boolean => {
      const problem = gameProblem(b, nums);
      if (problem) {
        say(problem, true);
        return false;
      }
      if (edit((x) => void x.games.splice(at, 0, nums), 'games')) return false;
      drawGames();
      say(`O jogo ${spaced(nums)} entrou no bolão.`);
      return true;
    };

    const grid = h('div', { class: 'grid', role: 'group', 'aria-label': 'Marque de 6 a 20 dezenas' });
    const marked = h('span', { class: 'mono' });
    const notice = h('p', { class: 'notice', role: 'status' });
    const drawGrid = (): void => {
      const { nums } = picked;
      renderVolante(grid, {
        selected: nums,
        label: (n) => `Dezena ${twoDigits(n)}`,
        onToggle: (n) => {
          notice.textContent = '';
          if (nums.has(n)) nums.delete(n);
          else if (nums.size < 20) nums.add(n);
          else notice.textContent = `A ${twoDigits(n)} não entrou: 20 dezenas é o máximo.`;
          drawGrid();
        },
      });
      marked.textContent = nums.size < 6 ? `${nums.size} de 6` : `${nums.size}: ${money(priceCents(nums.size))}`;
      addPicked.disabled = nums.size < 6;
    };
    const addPicked = button('Pôr este jogo', 'action', () => {
      if (!addGame([...picked.nums].sort((x, y) => x - y))) return;
      picked.nums.clear();
      drawGrid();
      grid.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
    });

    /* link */
    const drawShare = (): void => {
      const unpaid = b.people
        .map((p, i) => ({ p, text: `${personName(p, i)} (${cotas(p.quotas)})` }))
        .filter(({ p }) => !p.paid)
        .map(({ text }) => text);
      const warnings = [
        unpaid.length ? `Ainda sem pagamento marcado: ${unpaid.join(', ')}. Na divisão do prêmio essas cotas contam igual.` : '',
        b.people.some((p) => !p.name.trim()) ? 'Há participante sem nome.' : '',
        b.people.length ? '' : 'O bolão não tem participantes.',
        b.games.length ? '' : 'O bolão não tem jogos.',
      ].filter(Boolean);
      cautions.replaceChildren(
        ...(warnings.length ? [h('ul', { class: 'cautions' }, ...warnings.map((w) => h('li', {}, w)))] : []),
      );
      makeLink.textContent = warnings.length ? 'Gerar link mesmo assim' : 'Gerar link';
      // o link antigo não vale para o bolão alterado
      linkBox.replaceChildren();
    };

    function showLink(): void {
      // garante que um número ainda em edição seja gravado antes
      blurInput();
      if (view.querySelector('.editor [aria-invalid]')) {
        return say('Há um campo com erro, que não ficou salvo. Corrija antes de gerar o link.', true);
      }
      const now = loadAll(storage()).find((x) => x.id === b.id);
      if (JSON.stringify(now) !== JSON.stringify(b)) {
        return reload('Este bolão mudou em outra aba. Confira a versão mais nova e gere o link de novo.');
      }
      const link = `${location.origin}${location.pathname}#b=${encodeShare(b)}`;
      const box = h('input', { type: 'text', readonly: '', 'aria-label': 'Link de leitura' });
      box.value = link;
      const told = h('p', {});
      const copy = button('Copiar link', 'action', async () => {
        try {
          await navigator.clipboard.writeText(link);
          told.textContent = 'Link copiado.';
        } catch {
          box.focus();
          box.select();
          told.textContent = 'O navegador não deixou copiar. O link está selecionado: copie por aí.';
        }
      });
      linkBox.replaceChildren(
        box,
        h('div', { class: 'actions' }, copy, h('a', { href: link, target: '_blank', rel: 'noopener', class: 'switch' }, 'Ver como o grupo vê')),
        told,
        ...(link.length > LONG_LINK
          ? [h('p', { class: 'warning' }, `O link tem ${fmt(link.length)} caracteres e alguns aplicativos cortam links assim. Mande e abra você mesmo para conferir.`)]
          : []),
      );
      copy.focus({ preventScroll: true });
    }

    /** Atualiza o que é calculado, sem tocar nos campos em edição. */
    function refresh(): void {
      title.textContent = titleOf(b);
      // no meio de tirar ou pôr alguém, as linhas ainda não batem; quem chamou atualiza de novo
      if (rows.length === b.people.length) for (const row of rows) row.update();
      accounts.replaceChildren(...sumsView(b));
      outcome.replaceChildren(...resultView(b, draws));
      drawShare();
    }

    /* excluir */
    const removal = h('div', { class: 'actions' });
    const askRemoval = (): void => {
      const keep = button('Manter', 'switch', () => {
        removal.replaceChildren(ask);
        ask.focus();
      });
      const ask = button('Excluir bolão', 'switch', () => {
        removal.replaceChildren(
          h('p', {}, `Excluir "${titleOf(b)}" deste navegador? Só volta se você tiver baixado uma cópia.`),
          button('Excluir de vez', 'action', () => {
            const error = removeBolao(storage(), b.id);
            if (error) return say(error, true);
            const name = titleOf(b);
            showList();
            goTop();
            say(`"${name}" foi excluído.`);
          }),
          keep,
        );
        keep.focus();
      });
      removal.replaceChildren(ask);
    };

    const name = field('Nome do bolão', b.name, { maxlength: String(MAX_NAME) }, (text) => edit((x) => void (x.name = text)));
    const contest = numberField(
      'Número do concurso',
      { maxlength: '5' },
      MAX_CONTEST,
      () => b.contest,
      () => `${contestError} Continua valendo o ${b.contest}.`,
      (n) => edit((x) => void (x.contest = n)),
    );
    const receipt = field('Número do comprovante', b.receipt, { maxlength: String(MAX_RECEIPT) }, (text) =>
      edit((x) => void (x.receipt = text)),
    );

    for (const person of b.people) addRow(person);
    drawGames();
    drawGrid();
    askRemoval();
    refresh();

    const section = (text: string, note: string | null, ...body: HTMLElement[]): HTMLElement =>
      h('section', { class: 'strip' }, h('div', { class: 'words' }, h('h2', {}, text), note ? h('p', {}, note) : null), h('div', {}, ...body));

    open = { id: b.id, seen: () => b, addGame: (nums) => addGame(nums) };
    swap(
      view,
      h(
        'div',
        { class: 'editor' },
        h(
          'div',
          { class: 'words pool-head' },
          button('Voltar para a lista', 'switch', () => {
            blurInput();
            showList();
            goTop();
          }),
          title,
          h('p', {}, 'Os textos ficam salvos na hora; cotas e concurso, ao sair do campo.'),
        ),
        section('Aposta', null, h('div', { class: 'entries' }, name.el, contest.el, receipt.el)),
        section('Participantes', '"Pagou" é só uma marcação sua. O site não movimenta dinheiro.', peopleList, addPerson),
        section(
          'Jogos',
          'Copie aqui os jogos do comprovante.',
          gameList,
          h(
            'div',
            { class: 'board' },
            h('div', { class: 'slip' }, h('p', { class: 'slip-head' }, h('span', {}, 'Marcar um jogo'), marked), grid, notice),
          ),
          addPicked,
        ),
        section('Contas', null, accounts),
        section('Resultado', null, outcome),
        section('Mandar para o grupo', 'O link mostra o bolão como está agora. Se algo mudar depois, gere outro.', share),
        section('Excluir', null, removal),
      ),
      1,
    );
    drawTray();
    if (!reloading) goTop();
  }

  /** Redesenha com o que está guardado, porque outra aba mexeu. */
  let reloading = false;
  function reload(message: string): void {
    const fresh = open && loadAll(storage()).find((x) => x.id === open?.id);
    reloading = true;
    if (fresh) showEditor(fresh);
    else showList();
    reloading = false;
    say(message, true);
  }

  // fechar ou recarregar a aba não tira o foco sozinho
  addEventListener('pagehide', blurInput);

  addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== KEY) return;
    if (!open) return drawList();
    const now = loadAll(storage()).find((x) => x.id === open?.id);
    if (!now) return reload('Este bolão foi excluído em outra aba.');
    if (JSON.stringify(now) !== JSON.stringify(open.seen())) reload('Este bolão mudou em outra aba. Esta é a versão mais nova.');
  });

  showList();
  return {
    root,
    receive: (nums) => {
      waiting.push(nums);
      drawTray();
    },
  };
}

let organizer: Organizer | undefined;

/** A tela é criada uma vez e reaproveitada, para um jogo novo não apagar o que está sendo digitado. */
export function renderBolao(el: HTMLElement, draws: Draw[] | null, pending?: number[]): void {
  organizer ??= createOrganizer(draws);
  if (pending) organizer.receive(pending);
  el.replaceChildren(organizer.root);
}

/* ---------- canhoto ---------- */

/** Só leitura. `b` é null quando o link veio cortado ou adulterado. */
export function renderReceipt(el: HTMLElement, b: Bolao | null, draws: Draw[] | null): void {
  if (!b) {
    el.replaceChildren(
      h('h1', {}, 'Este link não abriu.'),
      h(
        'p',
        { class: 'message' },
        'Ele chegou cortado ou foi alterado no caminho. Peça para quem organiza o bolão mandar o link de novo e abra o link inteiro.',
      ),
    );
    return;
  }
  const s = sums(b);
  el.replaceChildren(
    h(
      'div',
      { class: 'receipt' },
      h(
        'div',
        { class: 'slip' },
        h(
          'div',
          { class: 'stub' },
          h('p', { class: 'stamp' }, 'Cópia'),
          h('h1', {}, titleOf(b)),
          h('p', { class: 'official' }, 'O que vale é o comprovante da aposta.'),
          h('p', {}, 'Esta página mostra o que o organizador anotou quando gerou o link. Ela não prova que a aposta foi feita.'),
          facts([
            ['Concurso', String(b.contest)],
            ['Comprovante', b.receipt.trim() || 'não informado'],
          ]),
          ...sumsView(b),
        ),
        h(
          'section',
          { class: 'stub' },
          h('h2', {}, 'Participantes'),
          b.people.length
            ? h(
                'ul',
                { class: 'checked' },
                ...b.people.map((p, i) =>
                  h(
                    'li',
                    {},
                    h('span', {}, personName(p, i)),
                    h(
                      'span',
                      { class: 'mono' },
                      `${cotas(p.quotas)}${s.quota ? `, ${money(s.quota.each * p.quotas)}` : ''}, ${p.paid ? 'pago' : 'a pagar'}`,
                    ),
                  ),
                ),
              )
            : h('p', {}, 'Nenhum participante anotado.'),
        ),
        h(
          'section',
          { class: 'stub' },
          h('h2', {}, 'Jogos'),
          b.games.length
            ? h(
                'ul',
                { class: 'checked' },
                ...b.games.map((nums) =>
                  h('li', {}, h('span', { class: 'numbers' }, spaced(nums)), h('span', { class: 'mono' }, money(priceCents(nums.length)))),
                ),
              )
            : h('p', {}, 'Nenhum jogo anotado.'),
        ),
        h('section', { class: 'stub outcome' }, h('h2', {}, 'Resultado'), ...resultView(b, draws)),
      ),
    ),
  );
}
