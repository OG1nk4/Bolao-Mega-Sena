import { priceCents, uniqueCombos } from './games.ts';
import { quotaValue } from './settle.ts';
import {
  MAX_GAMES,
  MAX_NAME,
  MAX_PEOPLE,
  MAX_SEXTETS,
  importJson,
  loadAll,
  parseBolao,
  saveAll,
} from './store.ts';
import type { Bolao } from './types.ts';

/** Limites da tela, mais curtos que os do armazenamento para pegar erro de digitação. */
export const MAX_CONTEST = 99_999;
export const MAX_QUOTAS = 9_999;

const NOT_SAVED =
  'Não ficou salvo: o navegador recusou guardar. Ele pode estar sem espaço ou em modo privado.';

export type Change = { ok: true; bolao: Bolao } | { ok: false; error: string; stale: boolean };

const fail = (error: string, stale = false): Change => ({ ok: false, error, stale });

/** Inteiro de 1 a `max` escrito só com algarismos; null para o resto. */
export function parseCount(text: string, max: number): number | null {
  const clean = text.trim();
  if (!/^\d{1,15}$/.test(clean)) return null;
  const n = Number(clean);
  return n >= 1 && n <= max ? n : null;
}

/** Id que nenhum bolão de `list` usa. randomUUID não existe em página sem https. */
function newId(list: Bolao[]): string {
  let id: string;
  do {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } while (list.some((b) => b.id === id));
  return id;
}

export function createBolao(s: Storage, name: string, contest: number): Change {
  const list = loadAll(s);
  const bolao: Bolao = { id: newId(list), name: name.trim(), contest, people: [], games: [], receipt: '' };
  return saveAll(s, [...list, bolao]) ? { ok: true, bolao } : fail(NOT_SAVED);
}

/**
 * Relê o que está guardado, aplica `edit` em uma cópia e grava.
 * `list` diz qual lista a mudança acessa por posição: se ela mudou em outra aba desde `seen`,
 * nada é gravado, para não alterar a pessoa ou o jogo errado.
 */
export function changeBolao(
  s: Storage,
  seen: Bolao,
  edit: (b: Bolao) => void,
  list?: 'people' | 'games',
): Change {
  const all = loadAll(s);
  const at = all.findIndex((b) => b.id === seen.id);
  if (at < 0) return fail('Não ficou salvo: este bolão não está mais guardado neste navegador.', true);
  if (list && JSON.stringify(all[at][list]) !== JSON.stringify(seen[list])) {
    return fail('Este bolão mudou em outra aba. A tela agora mostra a versão mais nova; refaça a última alteração.', true);
  }
  const next = structuredClone(all[at]);
  edit(next);
  if (!parseBolao(next)) return fail('Não ficou salvo: a alteração passa dos limites de um bolão.');
  all[at] = next;
  return saveAll(s, all) ? { ok: true, bolao: next } : fail(NOT_SAVED);
}

/** null quando deu certo; senão, a mensagem de erro. */
export function removeBolao(s: Storage, id: string): string | null {
  return saveAll(s, loadAll(s).filter((b) => b.id !== id))
    ? null
    : 'Não foi excluído: o navegador recusou gravar.';
}

export const sextets = (games: number[][]): number =>
  games.reduce((sum, g) => sum + priceCents(g.length) / priceCents(6), 0);

/** Por que o jogo não cabe no bolão; null se cabe. */
export function gameProblem(b: Bolao, nums: number[]): string | null {
  if (b.games.length >= MAX_GAMES) return `O bolão já tem ${MAX_GAMES} jogos, o máximo.`;
  if (sextets([...b.games, nums]) > MAX_SEXTETS) {
    return `O jogo não entrou: os jogos do bolão somariam mais de ${MAX_SEXTETS.toLocaleString('pt-BR')} combinações, o máximo que o site confere.`;
  }
  return null;
}

export function personProblem(b: Bolao): string | null {
  return b.people.length >= MAX_PEOPLE ? `O bolão já tem ${MAX_PEOPLE} participantes, o máximo.` : null;
}

let lastUnique = { key: '', value: 0 };

export type Sums = {
  /** centavos */
  cost: number;
  quotas: number;
  paid: number;
  /** null sem cotas ou sem jogos */
  quota: { each: number; surplus: number } | null;
  sextets: number;
  /** sextinas sem contar as repetidas */
  unique: number;
};

export function sums(b: Bolao): Sums {
  const quotas = b.people.reduce((sum, p) => sum + p.quotas, 0);
  const count = sextets(b.games);
  const cost = count * priceCents(6);
  // contar sextinas é a parte lenta; só refaz quando os jogos mudam
  const key = JSON.stringify(b.games);
  if (lastUnique.key !== key) lastUnique = { key, value: uniqueCombos(b.games) };
  return {
    cost,
    quotas,
    paid: b.people.reduce((sum, p) => sum + (p.paid ? p.quotas : 0), 0),
    quota: cost > 0 ? quotaValue(cost, quotas) : null,
    sextets: count,
    unique: lastUnique.value,
  };
}

export type Restored = { added: number; same: number; copies: number };

const COPY = ' (cópia)';
/** Corta por caractere inteiro, para não partir um emoji ao meio. */
function copyName(name: string): string {
  let kept = '';
  for (const char of name) {
    if (kept.length + char.length > MAX_NAME - COPY.length) break;
    kept += char;
  }
  return kept + COPY;
}
const content = (b: Bolao, name = b.name): string =>
  JSON.stringify([name, b.contest, b.people, b.games, b.receipt]);

/** Junta a cópia ao que já existe, sem apagar nem trocar nada. Texto = mensagem de erro. */
export function restoreCopy(s: Storage, text: string): Restored | string {
  const incoming = importJson(text);
  if (!incoming) return 'Este arquivo não é uma cópia válida. Nada foi alterado.';
  const list = loadAll(s);
  const done: Restored = { added: 0, same: 0, copies: 0 };
  for (const b of incoming) {
    const current = list.find((x) => x.id === b.id);
    if (!current) {
      list.push(b);
      done.added++;
      continue;
    }
    // mesmo bolão com conteúdo diferente entra ao lado, a não ser que já tenha entrado antes
    const name = copyName(b.name);
    if (content(current) === content(b) || list.some((x) => content(x) === content(b, name))) {
      done.same++;
      continue;
    }
    list.push({ ...b, id: newId([...list, ...incoming]), name });
    done.copies++;
  }
  if (done.added + done.copies === 0) return done;
  return saveAll(s, list) ? done : 'A cópia não foi restaurada: o navegador recusou guardar. Nada foi alterado.';
}
