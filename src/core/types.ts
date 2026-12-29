/** prize em centavos, por aposta premiada */
export type Tier = { winners: number; prize: number };

export type Draw = {
  n: number;
  /** AAAA-MM-DD */
  date: string;
  nums: number[];
  t6: Tier;
  t5: Tier;
  t4: Tier;
  /** arrecadação em centavos; null quando não informada */
  revenue: number | null;
};

export type Person = { name: string; quotas: number; paid: boolean };

export type Bolao = {
  id: string;
  name: string;
  contest: number;
  people: Person[];
  games: number[][];
  receipt: string;
};
