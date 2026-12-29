/**
 * Atualiza public/data/draws.json. Rodar com: node scripts/update-draws.ts
 * As respostas das APIs são dados não confiáveis: tudo é conferido antes de gravar.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Draw, Tier } from '../src/core/types.ts';

const CAIXA = 'https://servicebus2.caixa.gov.br/portaldeloterias/api/megasena';
const FALLBACK = 'https://loteriascaixa-api.herokuapp.com/api/megasena';
const FILE = new URL('../public/data/draws.json', import.meta.url);
/** Atraso máximo buscado concurso por concurso na Caixa; acima disso, usa a lista completa. */
const SMALL_GAP = 20;

export type Fetcher = (url: string) => Promise<unknown>;

function record(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${what}: esperado um objeto`);
  }
  return value as Record<string, unknown>;
}

function list(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${what}: esperada uma lista`);
  return value;
}

function amount(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${what}: esperado um número não negativo`);
  }
  return value;
}

const cents = (value: unknown, what: string): number => Math.round(amount(value, what) * 100);

/** DD/MM/AAAA para AAAA-MM-DD. */
function isoDate(value: unknown): string {
  const match = typeof value === 'string' ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value) : null;
  const iso = match ? `${match[3]}-${match[2]}-${match[1]}` : '';
  if (!isRealDate(iso)) throw new Error('data inválida');
  return iso;
}

function isRealDate(iso: string): boolean {
  const time = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === iso;
}

function numbers(value: unknown): number[] {
  return list(value, 'dezenas')
    .map((d) => {
      if (typeof d !== 'string' || !/^\d{1,2}$/.test(d)) throw new Error('dezena inválida');
      return Number(d);
    })
    .sort((a, b) => a - b);
}

/** Faixa 1 = sena, 2 = quina, 3 = quadra. */
function tiers(value: unknown, winnersKey: string): Pick<Draw, 't6' | 't5' | 't4'> {
  const rows = list(value, 'rateio').map((row) => record(row, 'rateio'));
  const tier = (faixa: number): Tier => {
    const row = rows.find((r) => r.faixa === faixa);
    if (!row) throw new Error(`rateio sem a faixa ${faixa}`);
    return {
      winners: amount(row[winnersKey], 'ganhadores'),
      prize: cents(row.valorPremio, 'valorPremio'),
    };
  };
  return { t6: tier(1), t5: tier(2), t4: tier(3) };
}

/** A arrecadação vem zerada nos concursos antigos: zero significa "não informada". */
function revenue(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return cents(value, 'valorArrecadado') || null;
}

export function fromCaixa(raw: unknown): Draw {
  const r = record(raw, 'resposta da Caixa');
  return {
    n: amount(r.numero, 'numero'),
    date: isoDate(r.dataApuracao),
    nums: numbers(r.listaDezenas),
    ...tiers(r.listaRateioPremio, 'numeroDeGanhadores'),
    revenue: revenue(r.valorArrecadado),
  };
}

export function fromFallback(raw: unknown): Draw {
  const r = record(raw, 'resposta da API reserva');
  return {
    n: amount(r.concurso, 'concurso'),
    date: isoDate(r.data),
    nums: numbers(r.dezenas),
    ...tiers(r.premiacoes, 'ganhadores'),
    revenue: revenue(r.valorArrecadado),
  };
}

const isCount = (v: number): boolean => Number.isSafeInteger(v) && v >= 0;

/**
 * Rateio já apurado. Logo depois do sorteio a fonte pode mostrar as faixas zeradas
 * ou com ganhadores sem valor; a quadra sempre tem ganhadores.
 */
function isApportioned(d: Draw): boolean {
  return d.t4.winners > 0 && [d.t6, d.t5, d.t4].every((t) => t.winners === 0 || t.prize > 0);
}

/** Lista de erros; [] = ok. Espera os concursos em ordem, do 1 em diante. */
export function validate(draws: Draw[]): string[] {
  if (draws.length === 0) return ['nenhum concurso'];
  const errors: string[] = [];
  let next = 1;
  for (const d of draws) {
    const at = `concurso ${d.n}`;
    if (!Number.isSafeInteger(d.n) || d.n < 1) errors.push(`${at}: número inválido`);
    else if (d.n > next) errors.push(`${at}: faltando concursos a partir do ${next}`);
    else if (d.n < next) errors.push(`${at}: repetido ou fora de ordem`);
    next = d.n + 1;
    if (!isRealDate(d.date)) errors.push(`${at}: data inválida`);
    if (d.nums.length !== 6) errors.push(`${at}: precisa de 6 dezenas`);
    if (!d.nums.every((v) => Number.isInteger(v) && v >= 1 && v <= 60)) {
      errors.push(`${at}: dezena fora de 1 a 60`);
    }
    if (new Set(d.nums).size !== d.nums.length) errors.push(`${at}: dezena repetida`);
    if (![d.t6, d.t5, d.t4].every((t) => isCount(t.winners) && isCount(t.prize))) {
      errors.push(`${at}: rateio inválido`);
    }
    if (!isApportioned(d)) errors.push(`${at}: rateio ainda não apurado`);
    if (d.revenue !== null && !(isCount(d.revenue) && d.revenue > 0)) {
      errors.push(`${at}: arrecadação inválida`);
    }
  }
  return errors;
}

/** Um sorteio por linha: compacto e com diferenças fáceis de ler. */
export function serialize(draws: Draw[]): string {
  return `[\n${draws.map((d) => JSON.stringify(d)).join(',\n')}\n]\n`;
}

async function attempt<T>(what: string, task: () => Promise<T>): Promise<T | null> {
  try {
    return await task();
  } catch (error) {
    console.warn(`${what}: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/**
 * Junta o histórico atual com o que há de novo. O que já está gravado não é reescrito,
 * exceto o último concurso gravado (o rateio pode ter sido corrigido depois) quando há resposta.
 * Um concurso novo ainda sem rateio fica para a próxima execução.
 */
export async function update(current: Draw[], get: Fetcher): Promise<Draw[]> {
  const byN = new Map(current.map((d) => [d.n, d]));
  const last = current.reduce((max, d) => Math.max(max, d.n), 0);
  const latest = await attempt('Caixa', async () => fromCaixa(await get(CAIXA)));

  /** Não troca rateio apurado por pendente, nem perde uma arrecadação já conhecida. */
  const put = (d: Draw): void => {
    const old = byN.get(d.n);
    if (old && isApportioned(old) && !isApportioned(d)) return;
    byN.set(d.n, d.revenue === null && old ? { ...d, revenue: old.revenue } : d);
  };
  /** Concursos com rateio apurado vindos da Caixa nesta execução: a reserva não os troca. */
  const confirmed = new Set<number>();
  if (latest && isApportioned(latest)) confirmed.add(latest.n);

  const fromCaixaByNumber = async (from: number, to: number): Promise<void> => {
    for (let n = from; n <= to; n++) {
      const d = fromCaixa(await get(`${CAIXA}/${n}`));
      if (d.n !== n) throw new Error(`pedido o concurso ${n}, veio o ${d.n}`);
      put(d);
      if (isApportioned(d)) confirmed.add(n);
    }
  };

  let done = false;
  if (latest && last > 0 && latest.n - last <= SMALL_GAP) {
    done =
      (await attempt('Caixa', async () => {
        await fromCaixaByNumber(last, latest.n - 1);
        return true;
      })) === true;
  }

  if (!done) {
    const full = await attempt('API reserva', async () =>
      list(await get(FALLBACK), 'API reserva').map(fromFallback),
    );
    if (!full && !latest) throw new Error('nenhuma fonte respondeu');
    for (const d of full ?? []) {
      if (d.n >= last && !confirmed.has(d.n)) put(d);
    }
    // o último gravado ainda não foi relido na Caixa: tenta de novo, mesmo com a reserva à frente
    if (latest && last > 0 && latest.n > last && !confirmed.has(last)) {
      await attempt('Caixa', () => fromCaixaByNumber(last, last));
    }
    const listed = (full ?? []).reduce((max, d) => Math.max(max, d.n), last);
    // lista um pouco atrasada: busca na Caixa o que falta
    if (latest && listed > 0 && latest.n - listed <= SMALL_GAP) {
      await fromCaixaByNumber(listed + 1, latest.n - 1);
    }
    if (!latest && (full ?? []).every((d) => d.n < last)) {
      throw new Error('a API reserva está atrás do arquivo atual');
    }
  }

  if (latest && latest.n >= last) put(latest);

  const draws = [...byN.values()].sort((a, b) => a.n - b.n);
  // só descarta concurso novo; um gravado sem rateio faz a validação falhar e nada é escrito
  for (let d = draws.at(-1); d && d.n > last && !isApportioned(d); d = draws.at(-1)) {
    console.warn(`concurso ${d.n}: rateio ainda não apurado, fica para a próxima`);
    draws.pop();
  }
  const errors = validate(draws);
  if (draws.length < current.length) errors.push('menos concursos que o arquivo atual');
  if (errors.length > 0) throw new Error(errors.slice(0, 10).join('; '));
  return draws;
}

const getJson: Fetcher = async (url) => {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

async function main(): Promise<void> {
  const path = fileURLToPath(FILE);
  // arquivo corrompido interrompe aqui, sem sobrescrever
  const before = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const draws = await update(before ? (JSON.parse(before) as Draw[]) : [], getJson);
  const after = serialize(draws);
  if (after === before.replaceAll('\r\n', '\n')) {
    console.log(`Sem novidade: ${draws.length} concursos.`);
    return;
  }
  writeFileSync(`${path}.tmp`, after);
  renameSync(`${path}.tmp`, path);
  console.log(`Gravados ${draws.length} concursos, até ${draws[draws.length - 1].date}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
