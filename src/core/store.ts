import { isValidGame, priceCents } from './games.ts';
import type { Bolao, Person } from './types.ts';

export const KEY = 'bolao-mega:boloes';
const BACKUP_KEY = 'bolao-mega:backup';

export const MAX_GAMES = 100;
export const MAX_PEOPLE = 100;
/** Sextinas somadas de todos os jogos; acima disso a conferência trava a página. */
export const MAX_SEXTETS = 500_000;
export const MAX_NAME = 80;
export const MAX_RECEIPT = 200;
/** Folga sobre o maior link que um bolão dentro dos limites acima gera. */
const MAX_SHARE = 200_000;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 1;

/** Converte todos os itens; null se não for lista, passar de `max` ou um item falhar. */
function parseList<T>(raw: unknown, max: number, parse: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(raw) || raw.length > max) return null;
  const list: T[] = [];
  // for...of também passa pelos buracos da lista, que every e map pulam
  for (const item of raw) {
    const parsed = parse(item);
    if (parsed === null) return null;
    list.push(parsed);
  }
  return list;
}

function parsePerson(raw: unknown): Person | null {
  if (!isObject(raw)) return null;
  const { name, quotas, paid } = raw;
  if (!isText(name, MAX_NAME) || !isCount(quotas) || typeof paid !== 'boolean') return null;
  return { name, quotas, paid };
}

function parseGame(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const nums: number[] = Array.from(raw);
  return isValidGame(nums) ? nums : null;
}

/** Porta de entrada de todo bolão vindo de fora: devolve uma cópia só com os campos conhecidos. */
export function parseBolao(raw: unknown): Bolao | null {
  if (!isObject(raw)) return null;
  const { id, name, contest, receipt } = raw;
  if (!isText(id, MAX_NAME) || id === '') return null;
  if (!isText(name, MAX_NAME) || !isCount(contest) || !isText(receipt, MAX_RECEIPT)) return null;

  const people = parseList(raw.people, MAX_PEOPLE, parsePerson);
  const games = parseList(raw.games, MAX_GAMES, parseGame);
  if (!people || !games) return null;
  const sextets = games.reduce((sum, g) => sum + priceCents(g.length) / priceCents(6), 0);
  if (sextets > MAX_SEXTETS) return null;
  if (!Number.isSafeInteger(people.reduce((sum, p) => sum + p.quotas, 0))) return null;

  return { id, name, contest, people, games, receipt };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Lê o texto guardado; `corrupt` quando algo nele se perderia ao gravar por cima. */
function readStored(text: string): { list: Bolao[]; corrupt: boolean } {
  const raw = parseJson(text);
  if (!Array.isArray(raw)) return { list: [], corrupt: true };
  const list = raw.map(parseBolao).filter((b) => b !== null);
  return { list, corrupt: list.length !== raw.length };
}

/** A reserva é uma lista dos textos rejeitados; um valor fora desse formato entra como item. */
function readBackups(text: string | null): string[] {
  if (text === null) return [];
  const raw = parseJson(text);
  return Array.isArray(raw) && raw.every((t) => typeof t === 'string') ? raw : [text];
}

/** Acrescenta à reserva sem apagar o que já está lá; false se não der para guardar. */
function backup(s: Storage, text: string): boolean {
  try {
    const saved = readBackups(s.getItem(BACKUP_KEY));
    if (!saved.includes(text)) s.setItem(BACKUP_KEY, JSON.stringify([...saved, text]));
    return true;
  } catch {
    return false;
  }
}

export function loadAll(s: Storage): Bolao[] {
  let text: string | null;
  try {
    text = s.getItem(KEY);
  } catch {
    return [];
  }
  if (text === null) return [];
  const { list, corrupt } = readStored(text);
  if (corrupt) backup(s, text);
  return list;
}

/**
 * false, sem gravar, se algum bolão não passar em parseBolao ou o navegador recusar.
 * Um valor corrompido só é trocado depois de ir para a reserva.
 */
export function saveAll(s: Storage, list: Bolao[]): boolean {
  const valid = parseList(list, Number.MAX_SAFE_INTEGER, parseBolao);
  if (!valid) return false;
  try {
    const old = s.getItem(KEY);
    if (old !== null && readStored(old).corrupt && !backup(s, old)) return false;
    s.setItem(KEY, JSON.stringify(valid));
    return true;
  } catch {
    return false;
  }
}

export function exportJson(list: Bolao[]): string {
  return JSON.stringify(list, null, 2);
}

/** null = arquivo inválido; um item ruim ou um id repetido recusa o arquivo inteiro. */
export function importJson(text: string): Bolao[] | null {
  const list = parseList(parseJson(text), Number.MAX_SAFE_INTEGER, parseBolao);
  if (!list || new Set(list.map((b) => b.id)).size !== list.length) return null;
  return list;
}

/** base64url (sem preenchimento) do JSON em UTF-8. */
export function encodeShare(b: Bolao): string {
  const bytes = new TextEncoder().encode(JSON.stringify(b));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** Aceita o texto com ou sem o `#`; null para qualquer link cortado ou adulterado. */
export function decodeShare(hash: string): Bolao | null {
  const text = hash.startsWith('#') ? hash.slice(1) : hash;
  // atob ignora espaços, por isso o alfabeto é conferido antes
  if (text.length > MAX_SHARE || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return parseBolao(parseJson(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  } catch {
    return null;
  }
}
