import { describe, expect, it } from 'vitest';
import { fromCaixa, fromFallback, serialize, update, validate } from '../scripts/update-draws.ts';
import type { Draw } from '../src/core/types.ts';
import file from '../public/data/draws.json';

const rateio = [
  { faixa: 1, numeroDeGanhadores: 0, valorPremio: 0 },
  { faixa: 2, numeroDeGanhadores: 17, valorPremio: 39158.92 },
  { faixa: 3, numeroDeGanhadores: 2016, valorPremio: 330.21 },
];

const caixa = (over: Record<string, unknown> = {}) => ({
  numero: 1,
  dataApuracao: '11/03/1996',
  listaDezenas: ['04', '05', '30', '33', '41', '52'],
  listaRateioPremio: rateio,
  valorArrecadado: 0,
  ...over,
});

const fallback = (over: Record<string, unknown> = {}) => ({
  concurso: 1,
  data: '11/03/1996',
  dezenas: ['04', '05', '30', '33', '41', '52'],
  premiacoes: rateio.map((r) => ({
    faixa: r.faixa,
    ganhadores: r.numeroDeGanhadores,
    valorPremio: r.valorPremio,
  })),
  valorArrecadado: 0,
  ...over,
});

const draw = (n: number, over: Partial<Draw> = {}): Draw => ({ ...fromCaixa(caixa()), n, ...over });

const expected: Draw = {
  n: 1,
  date: '1996-03-11',
  nums: [4, 5, 30, 33, 41, 52],
  t6: { winners: 0, prize: 0 },
  t5: { winners: 17, prize: 3915892 },
  t4: { winners: 2016, prize: 33021 },
  revenue: null,
};

describe.each([
  ['fromCaixa', fromCaixa, caixa],
  ['fromFallback', fromFallback, fallback],
])('%s', (_name, convert, raw) => {
  it('converte o concurso 1', () => {
    expect(convert(raw())).toEqual(expected);
  });

  it('guarda a arrecadação em centavos', () => {
    expect(convert(raw({ valorArrecadado: 35925480.57 })).revenue).toBe(3592548057);
  });

  it('recusa resposta malformada', () => {
    expect(() => convert(null)).toThrow();
    expect(() => convert('<html>bloqueado</html>')).toThrow();
    expect(() => convert(raw({ valorArrecadado: 'muito' }))).toThrow();
  });
});

describe('conversão estrita', () => {
  it('recusa dezena que não é número', () => {
    expect(() => fromCaixa(caixa({ listaDezenas: ['04', '05', '30', '33', '41', 'x'] }))).toThrow();
  });

  it('recusa data impossível', () => {
    expect(() => fromCaixa(caixa({ dataApuracao: '31/02/1996' }))).toThrow();
  });

  it('recusa rateio sem uma das faixas', () => {
    expect(() => fromFallback(fallback({ premiacoes: [] }))).toThrow();
  });
});

describe('validate', () => {
  it('aceita uma sequência correta', () => {
    expect(validate([draw(1), draw(2)])).toEqual([]);
  });

  it.each([
    ['lista vazia', []],
    ['concurso faltando', [draw(1), draw(3)]],
    ['concurso repetido', [draw(1), draw(1)]],
    ['dezena repetida', [draw(1, { nums: [4, 4, 30, 33, 41, 52] })]],
    ['dezena 61', [draw(1, { nums: [4, 5, 30, 33, 41, 61] })]],
    ['cinco dezenas', [draw(1, { nums: [4, 5, 30, 33, 41] })]],
    ['prêmio quebrado', [draw(1, { t4: { winners: 1, prize: 0.5 } })]],
    ['ganhadores sem prêmio', [draw(1, { t5: { winners: 17, prize: 0 } })]],
    ['quadra sem ganhadores', [draw(1, { t4: { winners: 0, prize: 0 } })]],
  ])('acusa %s', (_name, draws) => {
    expect(validate(draws)).not.toEqual([]);
  });
});

describe('update', () => {
  const rawCaixa = (n: number) => caixa({ numero: n });
  const rawList = (last: number) =>
    Array.from({ length: last }, (_, i) => fallback({ concurso: i + 1 }));
  const numbers = (draws: Draw[]) => draws.map((d) => d.n);

  function source(opts: { latest?: number; list?: number }) {
    const calls: string[] = [];
    const get = async (url: string): Promise<unknown> => {
      calls.push(url);
      if (url.includes('caixa.gov.br')) {
        if (opts.latest === undefined) throw new Error('HTTP 403');
        const n = url.match(/megasena\/(\d+)$/)?.[1];
        return rawCaixa(n ? Number(n) : opts.latest);
      }
      if (opts.list === undefined) throw new Error('HTTP 503');
      return rawList(opts.list);
    };
    return { calls, get };
  }

  it('com arquivo vazio pede a lista completa de uma vez', async () => {
    const { calls, get } = source({ latest: 100, list: 100 });
    const draws = await update([], get);
    expect(draws).toHaveLength(100);
    expect(calls).toHaveLength(2);
  });

  it('com atraso pequeno usa só a Caixa', async () => {
    const { calls, get } = source({ latest: 5 });
    const draws = await update([draw(1), draw(2), draw(3)], get);
    expect(numbers(draws)).toEqual([1, 2, 3, 4, 5]);
    expect(calls.every((u) => u.includes('caixa.gov.br'))).toBe(true);
    expect(calls).toHaveLength(3);
  });

  it('cai para a lista completa quando a Caixa bloqueia', async () => {
    const { get } = source({ list: 4 });
    expect(numbers(await update([draw(1), draw(2)], get))).toEqual([1, 2, 3, 4]);
  });

  it('completa com a Caixa o que falta na lista', async () => {
    const { get } = source({ latest: 52, list: 50 });
    expect(await update([], get)).toHaveLength(52);
  });

  it('não reescreve o histórico antigo com o que vem da lista', async () => {
    const old = draw(1, { nums: [1, 2, 3, 4, 5, 6] });
    const { get } = source({ list: 3 });
    expect((await update([old, draw(2)], get))[0]).toEqual(old);
  });

  it('falha sem nenhuma fonte', async () => {
    const { get } = source({});
    await expect(update([draw(1)], get)).rejects.toThrow();
  });

  it('falha quando a fonte está atrás do arquivo e a Caixa bloqueia', async () => {
    const { get } = source({ list: 2 });
    await expect(update([draw(1), draw(2), draw(3)], get)).rejects.toThrow();
  });

  it('falha quando o resultado não passa na validação', async () => {
    const { get } = source({ latest: 100, list: 40 });
    await expect(update([], get)).rejects.toThrow(/faltando/);
  });
});

describe('rateio pendente e releitura do último', () => {
  const zeros = [1, 2, 3].map((faixa) => ({ faixa, numeroDeGanhadores: 0, valorPremio: 0 }));
  const noPrize = rateio.map((r) => ({ ...r, valorPremio: 0 }));
  const changed = rateio.map((r) => (r.faixa === 3 ? { ...r, valorPremio: 400 } : r));
  const numbers = (draws: Draw[]) => draws.map((d) => d.n);

  type Over = Record<string, unknown>;
  /** caixaN: resposta por concurso; 'falha' derruba a chamada. list: null = reserva fora do ar. */
  function source(opts: {
    latest: number | null;
    caixaN?: Record<number, Over | 'falha'>;
    list?: Over[] | null;
  }) {
    const calls: string[] = [];
    const get = async (url: string): Promise<unknown> => {
      calls.push(url);
      if (!url.includes('caixa.gov.br')) {
        if (!opts.list) throw new Error('HTTP 503');
        return opts.list;
      }
      if (opts.latest === null) throw new Error('HTTP 403');
      const n = Number(url.match(/megasena\/(\d+)$/)?.[1] ?? opts.latest);
      const over = opts.caixaN?.[n] ?? {};
      if (over === 'falha') throw new Error('HTTP 500');
      return caixa({ numero: n, ...over });
    };
    return { calls, get };
  }

  const listed = (last: number, over: Record<number, Over> = {}) =>
    Array.from({ length: last }, (_, i) => fallback({ concurso: i + 1, ...over[i + 1] }));
  const pending = (list: typeof zeros) =>
    list.map((r) => ({ faixa: r.faixa, ganhadores: r.numeroDeGanhadores, valorPremio: 0 }));
  const stale = draw(2, { t4: { winners: 0, prize: 0 } });

  it.each([
    ['tudo zerado', zeros],
    ['ganhadores sem prêmio', noPrize],
  ])('não grava o concurso mais novo com %s', async (_name, listaRateioPremio) => {
    const { get } = source({ latest: 4, caixaN: { 4: { listaRateioPremio } } });
    expect(numbers(await update([draw(1), draw(2)], get))).toEqual([1, 2, 3]);
  });

  it('descarta o mais novo sem rateio vindo da reserva', async () => {
    const { get } = source({ latest: null, list: listed(3, { 3: { premiacoes: pending(zeros) } }) });
    expect(numbers(await update([draw(1)], get))).toEqual([1, 2]);
  });

  it('atualiza o último gravado quando o prêmio muda', async () => {
    const { get } = source({ latest: 3, caixaN: { 2: { listaRateioPremio: changed } } });
    expect((await update([draw(1), draw(2)], get))[1].t4.prize).toBe(40000);
  });

  it('pede de novo o último se a releitura falhou e a reserva caiu', async () => {
    let failures = 1;
    const base = source({ latest: 3, caixaN: { 2: { listaRateioPremio: changed } } });
    const get = async (url: string) => {
      if (url.endsWith('/2') && failures-- > 0) throw new Error('HTTP 500');
      return base.get(url);
    };
    const draws = await update([draw(1), stale], get);
    expect(numbers(draws)).toEqual([1, 2, 3]);
    expect(draws[1].t4.prize).toBe(40000);
  });

  it('relê o último na Caixa mesmo quando a reserva já está à frente', async () => {
    let failures = 1;
    const base = source({ latest: 4, list: listed(3), caixaN: { 2: { listaRateioPremio: changed } } });
    const get = async (url: string) => {
      if (url.endsWith('/2') && failures-- > 0) throw new Error('HTTP 500');
      return base.get(url);
    };
    expect((await update([draw(1), draw(2)], get))[1].t4.prize).toBe(40000);
  });

  it('não acrescenta depois de um último sem rateio que não foi relido', async () => {
    const { get } = source({ latest: 3, caixaN: { 2: 'falha' } });
    await expect(update([draw(1), stale], get)).rejects.toThrow();
  });

  it('a reserva atrasada não apaga o rateio já gravado', async () => {
    const list = listed(2, { 2: { premiacoes: pending(zeros) } });
    const { get } = source({ latest: null, list });
    expect(await update([draw(1), draw(2)], get)).toEqual([draw(1), draw(2)]);
  });

  it('a Caixa sem rateio não apaga o que já está gravado', async () => {
    const { get } = source({ latest: 2, caixaN: { 2: { listaRateioPremio: zeros } } });
    expect(await update([draw(1), draw(2)], get)).toEqual([draw(1), draw(2)]);
  });

  it('a reserva não sobrescreve o que a Caixa acabou de confirmar', async () => {
    const { get } = source({ latest: 4, caixaN: { 2: { listaRateioPremio: changed }, 3: 'falha' }, list: listed(4) });
    expect((await update([draw(1), draw(2)], get))[1].t4.prize).toBe(40000);
  });

  it('mantém a arrecadação conhecida quando a releitura não traz', async () => {
    const old = draw(2, { revenue: 500 });
    const { get } = source({ latest: 2, caixaN: { 2: { valorArrecadado: undefined } } });
    expect((await update([draw(1), old], get))[1].revenue).toBe(500);
  });
});

describe('draws.json', () => {
  const draws = file as Draw[];

  it('tem o histórico completo e válido', () => {
    expect(draws.length).toBeGreaterThanOrEqual(3099);
    expect(validate(draws)).toEqual([]);
    expect(draws[0]).toEqual(expected);
  });

  it('serialize grava um sorteio por linha', () => {
    expect(serialize([draw(1), draw(2)]).trim().split('\n')).toHaveLength(4);
    expect(JSON.parse(serialize([draw(1)]))).toEqual([draw(1)]);
  });
});
