import { describe, expect, it } from 'vitest';
import {
  decodeShare,
  encodeShare,
  exportJson,
  importJson,
  loadAll,
  MAX_SEXTETS,
  parseBolao,
  saveAll,
} from '../src/core/store.ts';
import type { Bolao } from '../src/core/types.ts';

const KEY = 'bolao-mega:boloes';
const BACKUP = 'bolao-mega:backup';

function bolao(over: Partial<Bolao> = {}): Bolao {
  return {
    id: 'a',
    name: 'Firma',
    contest: 1,
    people: [{ name: 'João 🍀 <img onerror=x>', quotas: 2, paid: true }],
    games: [[4, 5, 30, 33, 41, 52]],
    receipt: '',
    ...over,
  };
}

class FakeStorage implements Storage {
  data = new Map<string, string>();
  get length(): number {
    return this.data.size;
  }
  clear(): void {
    this.data.clear();
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

const base64url = (text: string): string => Buffer.from(text, 'utf8').toString('base64url');
const person = { name: 'Ana', quotas: 1, paid: false };
const game = [1, 2, 3, 4, 5, 6];

const gameOf = (size: number): number[] => Array.from({ length: size }, (_, i) => i + 1);
/** 24 jogos que somam exatamente 500.000 sextinas. */
const fullBudget = [...Array(12).fill(20), 19, 15, 13, 12, 9, 7, 7, 6, 6, 6, 6, 6].map(gameOf);
const backups = (s: Storage): unknown => JSON.parse(s.getItem(BACKUP) ?? 'null');

describe('parseBolao', () => {
  it('aceita um bolão válido, também sem participantes e sem jogos', () => {
    expect(parseBolao(bolao())).toEqual(bolao());
    expect(parseBolao(bolao({ people: [], games: [] }))).toEqual(bolao({ people: [], games: [] }));
  });

  it('devolve só os campos conhecidos, em cópia', () => {
    const raw = { ...bolao(), extra: 1, people: [{ ...person, admin: true }] };
    const parsed = parseBolao(raw);
    expect(parsed).toStrictEqual(bolao({ people: [person] }));
    expect(parsed?.games[0]).not.toBe(raw.games[0]);
  });

  it('aceita os limites exatos', () => {
    const b = bolao({
      id: 'i'.repeat(80),
      name: 'n'.repeat(80),
      receipt: 'r'.repeat(200),
      people: Array.from({ length: 100 }, () => ({ ...person, name: 'p'.repeat(80) })),
      games: Array.from({ length: 100 }, () => game),
    });
    expect(parseBolao(b)).toEqual(b);
  });

  it('aceita até MAX_SEXTETS sextinas no total e recusa uma a mais', () => {
    expect(MAX_SEXTETS).toBe(500_000);
    expect(parseBolao(bolao({ games: fullBudget }))).not.toBeNull();
    expect(parseBolao(bolao({ games: [...fullBudget, game] }))).toBeNull();
  });

  it.each<[string, unknown]>([
    ['nulo', null],
    ['lista', [bolao()]],
    ['texto', 'x'],
    ['objeto vazio', {}],
  ])('recusa %s', (_, raw) => {
    expect(parseBolao(raw)).toBeNull();
  });

  it.each<[string, Record<string, unknown>]>([
    ['id vazio', { id: '' }],
    ['id longo', { id: 'i'.repeat(81) }],
    ['nome que não é texto', { name: 1 }],
    ['nome longo', { name: 'n'.repeat(81) }],
    ['concurso 0', { contest: 0 }],
    ['concurso fracionado', { contest: 1.5 }],
    ['concurso em texto', { contest: '1' }],
    ['comprovante longo', { receipt: 'r'.repeat(201) }],
    ['sem comprovante', { receipt: undefined }],
    ['participantes que não são lista', { people: {} }],
    ['participante nulo', { people: [null] }],
    ['participantes demais', { people: Array.from({ length: 101 }, () => person) }],
    ['nome de pessoa longo', { people: [{ ...person, name: 'p'.repeat(81) }] }],
    ['cota 0', { people: [{ ...person, quotas: 0 }] }],
    ['cota fracionada', { people: [{ ...person, quotas: 1.5 }] }],
    ['cota em texto', { people: [{ ...person, quotas: '1' }] }],
    ['pago que não é booleano', { people: [{ ...person, paid: 1 }] }],
    [
      'soma de cotas que passa do inteiro exato',
      { people: [{ ...person, quotas: Number.MAX_SAFE_INTEGER }, person] },
    ],
    ['jogos que não são lista', { games: 'x' }],
    ['jogo que não é lista', { games: ['123456'] }],
    ['jogo curto', { games: [[1, 2, 3, 4, 5]] }],
    ['jogo com dezena 99', { games: [[1, 2, 3, 4, 5, 99]] }],
    ['jogo com buraco', { games: [[1, 2, 3, , 4, 5, 6]] }],
    ['sextinas demais', { games: Array.from({ length: 13 }, () => gameOf(20)) }],
    ['jogos demais', { games: Array.from({ length: 101 }, () => game) }],
  ])('recusa %s', (_, over) => {
    expect(parseBolao({ ...bolao(), ...over })).toBeNull();
  });
});

describe('link de leitura', () => {
  it('vai e volta com acento, emoji e marcação no nome', () => {
    const b = bolao({ name: 'João 🍀 <img onerror=x>', receipt: 'nº 123' });
    const text = encodeShare(b);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeShare(text)).toEqual(b);
    expect(decodeShare(`#${text}`)).toEqual(b);
  });

  it('cabe o maior bolão permitido', () => {
    // caractere de controle é o que mais cresce no JSON (6 por 1)
    const wide = '\u0001';
    const b = bolao({
      id: wide.repeat(80),
      name: wide.repeat(80),
      receipt: wide.repeat(200),
      people: Array.from({ length: 100 }, () => ({ ...person, name: wide.repeat(80) })),
      games: Array.from({ length: 100 }, (_, g) =>
        Array.from({ length: g < 12 ? 20 : 6 }, (_, i) => i + 41),
      ),
    });
    expect(decodeShare(encodeShare(b))).toEqual(b);
  });

  it('recusa link vazio, cortado ou adulterado', () => {
    const text = encodeShare(bolao());
    expect(decodeShare('')).toBeNull();
    expect(decodeShare('#')).toBeNull();
    for (let i = 1; i < text.length; i++) expect(decodeShare(text.slice(0, i))).toBeNull();
    expect(decodeShare(`${text}!`)).toBeNull();
    expect(decodeShare(` ${text}`)).toBeNull();
    expect(decodeShare('%%%')).toBeNull();
    expect(decodeShare(base64url('null'))).toBeNull();
    expect(decodeShare(base64url(JSON.stringify(bolao({ games: [[1, 2, 3, 4, 5, 99]] }))))).toBeNull();
  });

  it('recusa bytes que não são UTF-8', () => {
    const bytes = Buffer.from(JSON.stringify(bolao({ name: 'X' })), 'utf8');
    bytes[bytes.indexOf('X')] = 0xff;
    expect(decodeShare(bytes.toString('base64url'))).toBeNull();
  });

  it('recusa link grande demais sem decodificar', () => {
    const padded = JSON.stringify(bolao()) + ' '.repeat(300_000);
    expect(decodeShare(base64url(padded))).toBeNull();
  });
});

describe('cópia em arquivo', () => {
  it('vai e volta, inclusive lista vazia', () => {
    const list = [bolao(), bolao({ id: 'b' })];
    expect(importJson(exportJson(list))).toEqual(list);
    expect(importJson('[]')).toEqual([]);
  });

  it.each(['', '{{', '[1]', '{}', 'null', JSON.stringify([bolao(), 1])])(
    'recusa o arquivo %j inteiro',
    (text) => {
      expect(importJson(text)).toBeNull();
    },
  );
});

describe('ids repetidos', () => {
  it('recusa o arquivo com dois bolões de mesmo id', () => {
    expect(importJson(exportJson([bolao(), bolao({ name: 'Outro' })]))).toBeNull();
  });
});

describe('armazenamento', () => {
  it('guarda e lê na chave principal, sem criar reserva', () => {
    const s = new FakeStorage();
    expect(loadAll(s)).toEqual([]);
    expect(saveAll(s, [bolao()])).toBe(true);
    expect(saveAll(s, [bolao(), bolao({ id: 'b' })])).toBe(true);
    expect(loadAll(s)).toEqual([bolao(), bolao({ id: 'b' })]);
    expect([...s.data.keys()]).toEqual([KEY]);
  });

  it.each(['{{', '{}', '[1]'])('com %j guardado, lê vazio e copia para a reserva', (raw) => {
    const s = new FakeStorage();
    s.setItem(KEY, raw);
    expect(loadAll(s)).toEqual([]);
    expect(s.getItem(KEY)).toBe(raw);
    expect(backups(s)).toEqual([raw]);
    expect(loadAll(s)).toEqual([]);
    expect(saveAll(s, [bolao()])).toBe(true);
    expect(backups(s)).toEqual([raw]);
  });

  it('mantém os bolões bons e guarda o original quando só um está estragado', () => {
    const s = new FakeStorage();
    const raw = JSON.stringify([bolao(), { id: 'b' }]);
    s.setItem(KEY, raw);
    expect(loadAll(s)).toEqual([bolao()]);
    expect(backups(s)).toEqual([raw]);
  });

  it('copia o valor corrompido antes de gravar, mesmo sem leitura antes', () => {
    const s = new FakeStorage();
    s.setItem(KEY, '{{');
    expect(saveAll(s, [bolao()])).toBe(true);
    expect(backups(s)).toEqual(['{{']);
  });

  it('não sobrescreve o valor corrompido se a reserva falhar', () => {
    const s = new FakeStorage();
    s.setItem(KEY, '{{');
    s.setItem = (key, value) => {
      if (key === BACKUP) throw new Error('quota');
      s.data.set(key, value);
    };
    expect(loadAll(s)).toEqual([]);
    expect(saveAll(s, [bolao()])).toBe(false);
    expect(s.getItem(KEY)).toBe('{{');
  });

  it('guarda na reserva os dois valores de corrupções seguidas', () => {
    const s = new FakeStorage();
    s.setItem(KEY, '{{');
    loadAll(s);
    expect(saveAll(s, [bolao()])).toBe(true);
    s.setItem(KEY, '}}');
    loadAll(s);
    expect(saveAll(s, [bolao()])).toBe(true);
    expect(backups(s)).toEqual(['{{', '}}']);
  });

  it('preserva uma reserva antiga que não é uma lista', () => {
    const s = new FakeStorage();
    s.setItem(BACKUP, '{{');
    s.setItem(KEY, '}}');
    loadAll(s);
    expect(backups(s)).toEqual(['{{', '}}']);
  });

  it.each<[string, Bolao]>([
    ['nome longo', bolao({ name: 'n'.repeat(81) })],
    ['concurso 0', bolao({ contest: 0 })],
    ['sextinas demais', bolao({ games: [...fullBudget, game] })],
  ])('não grava lista com bolão de %s', (_, bad) => {
    const s = new FakeStorage();
    saveAll(s, [bolao()]);
    const before = s.getItem(KEY);
    expect(saveAll(s, [bolao(), bad])).toBe(false);
    expect(s.getItem(KEY)).toBe(before);
    expect(s.getItem(BACKUP)).toBeNull();
  });

  it('informa quando o navegador recusa gravar', () => {
    const s = new FakeStorage();
    s.setItem = () => {
      throw new Error('quota');
    };
    expect(saveAll(s, [bolao()])).toBe(false);
  });

  it('não quebra quando o navegador recusa ler', () => {
    const s = new FakeStorage();
    s.getItem = () => {
      throw new Error('SecurityError');
    };
    expect(loadAll(s)).toEqual([]);
    expect(saveAll(s, [bolao()])).toBe(false);
  });
});
