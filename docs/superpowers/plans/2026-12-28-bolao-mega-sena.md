# Bolão Mega Sena Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Site estático com dados da Mega-Sena, avaliador de jogo e organizador de bolão, sem dinheiro passando pelo site.

**Architecture:** Funções puras em `src/core/` (testadas), telas em `src/ui/` sem framework, sorteios em um JSON versionado atualizado por GitHub Actions. Bolões ficam no `localStorage` e são compartilhados na parte `#` do link.

**Tech Stack:** TypeScript, Vite, Vitest, `@fontsource/barlow-condensed`, `@fontsource/ibm-plex-mono`. Sem biblioteca de gráficos.

**Spec:** `docs/superpowers/specs/2026-12-28-bolao-mega-sena-design.md`

## Global Constraints
- Interface toda em português do Brasil; funciona a partir de 360 px de largura.
- Dinheiro em centavos inteiros. Aposta de 6 dezenas: `600`. Total de combinações: `50063860`. Jogos de 6 a 20 dezenas, de 1 a 60.
- Rodapé: "Este site não é da Caixa, não vende apostas nem cotas. Para maiores de 18 anos." Sem janela que trava a entrada.
- Nunca prometer "números com mais chance".
- Texto digitado pelo usuário só entra na página por `textContent`, nunca por `innerHTML`.
- Cores: `#12141F`, `#E9E4D4`, `#E4572E`, `#F2C14E`. Fontes: Barlow Condensed (títulos), IBM Plex Mono (números), hospedadas no site.
- Proibido: gradientes, efeito de vidro, neon, emojis como ícones, grade de cartões arredondados iguais, texto de propaganda, Inter, Roboto, roxo de marca.
- Commits locais por tarefa na pasta `Bolao-Mega-Sena/`. **Push e publicação na Vercel só com autorização do usuário.**

## Review Focus
1. Concurso do bolão ainda não sorteado ou dados velhos: mostra "aguardando resultado", sem prêmio (Tarefa 4).
2. Link cortado ou adulterado: mensagem clara, nunca tela em branco (Tarefa 5).
3. Nome com acento, emoji ou `<img onerror>`: sobrevive ao link e aparece como texto (Tarefas 5 e 8).
4. Bolão sem participantes ou sem jogos: sem divisão por zero (Tarefa 4).
5. `localStorage` corrompido ou cópia inválida ao restaurar: não apaga o que existe (Tarefa 5).

## Arquivos
| Caminho | Responsabilidade |
|---|---|
| `src/core/types.ts` | `Draw`, `Bolao` |
| `src/core/games.ts` | preço, combinações, chance |
| `src/core/stats.ts` | estatísticas do histórico |
| `src/core/settle.ts` | conferência e divisão |
| `src/core/store.ts` | armazenamento e link |
| `scripts/update-draws.ts` | busca e valida sorteios |
| `.github/workflows/update-draws.yml` | agendamento |
| `public/data/draws.json` | histórico |
| `src/ui/{shell,volante,data,game,bolao}.ts`, `src/styles.css` | telas |

Testes em `tests/<nome>.test.ts`. Rodar: `npx vitest run tests/<nome>.test.ts`. Em cada tarefa com teste: escrever o teste, ver falhar, implementar, ver passar, commit.

---

### Task 1: Base do projeto e jogos

**Files:** Create `package.json`, `tsconfig.json`, `index.html`, `src/core/types.ts`, `src/core/games.ts`, `tests/games.test.ts`, `docs/` (copiar spec e plano)

**Interfaces — Produces:**
```ts
type Tier = { winners: number; prize: number };            // prize em centavos, por aposta premiada
type Draw = { n: number; date: string /* AAAA-MM-DD */; nums: number[]; t6: Tier; t5: Tier; t4: Tier; revenue: number | null };
type Person = { name: string; quotas: number; paid: boolean };
type Bolao = { id: string; name: string; contest: number; people: Person[]; games: number[][]; receipt: string };

isValidGame(nums: number[]): boolean
priceCents(size: number): number
combos(nums: number[]): number[][]          // todas as sextinas
uniqueCombos(games: number[][]): number
```

- [ ] Clonar `https://github.com/OG1nk4/Bolao-Mega-Sena` na pasta da sessão, criar a base Vite + TypeScript + Vitest e o `.gitignore`.
- [ ] Teste:
```ts
expect(priceCents(6)).toBe(600);
expect(priceCents(7)).toBe(4200);
expect(priceCents(20)).toBe(23256000);
expect(isValidGame([1,2,3,4,5,5])).toBe(false);
expect(isValidGame([1,2,3,4,5,61])).toBe(false);
expect(uniqueCombos([[1,2,3,4,5,6],[6,5,4,3,2,1]])).toBe(1);
expect(uniqueCombos([[1,2,3,4,5,6,7],[1,2,3,4,5,6]])).toBe(7);
```
- [ ] Implementar, rodar, commit `chore: base do projeto e cálculo de jogos`. Se o git não tiver identidade, usar `-c user.name=OG1nk4 -c user.email=OG1nk4@users.noreply.github.com` no commit.

### Task 2: Histórico e atualização

**Files:** Create `scripts/update-draws.ts`, `.github/workflows/update-draws.yml`, `public/data/draws.json`, `tests/update.test.ts`

**Interfaces — Produces:**
```ts
fromCaixa(raw: unknown): Draw          // numero, dataApuracao, listaDezenas, listaRateioPremio, valorArrecadado
fromFallback(raw: unknown): Draw       // concurso, data, dezenas, premiacoes, valorArrecadado
validate(draws: Draw[]): string[]      // lista de erros; [] = ok
```

- [ ] Testes: os dois conversores, com o mesmo concurso 1, dão `date: '1996-03-11'` e `nums: [4,5,30,33,41,52]`; `validate` acusa concurso faltando, dezena repetida e dezena 61; `revenue` zero vira `null`.
- [ ] Implementar. O script tenta a Caixa (`https://servicebus2.caixa.gov.br/portaldeloterias/api/megasena[/N]`), cai para `https://loteriascaixa-api.herokuapp.com/api/megasena`, e só grava se `validate` devolver `[]` e não houver menos concursos que o arquivo atual.
- [ ] Gerar `draws.json`. Esperado: pelo menos 3099 concursos e `validate` vazio. Conferir 5 concursos com a Caixa.
- [ ] Workflow diário e manual que roda o script e faz commit só se o arquivo mudou. O teste contra o bloqueio da Caixa só acontece depois do push; registrar isso no README.
- [ ] Commit `feat: histórico de sorteios e atualização automática`.

### Task 3: Estatísticas

**Files:** Create `src/core/stats.ts`, `tests/stats.test.ts`

**Interfaces — Consumes:** `Draw`. **Produces:**
```ts
frequency(d: Draw[]): number[]                 // tamanho 61, índice = dezena
delay(d: Draw[]): number[]                     // concursos desde a última saída; 0 = saiu no último
parity(d: Draw[]): number[]                    // tamanho 7, índice = quantidade de pares
lowCount(nums: number[]): number               // dezenas <= 31
type Bucket = { key: '0-1'|'2'|'3'|'4'|'5-6'; draws: number; quinaPerMillion: number; avgQuinaPrize: number | null };
popularity(d: Draw[]): Bucket[]                // ignora revenue null
pastHits(nums: number[], d: Draw[]): { quadra: number; quina: number; sena: number }   // conta concursos
```

- [ ] Testes com 3 sorteios montados à mão, verificando valores exatos de cada função; `avgQuinaPrize` é `null` sem ganhadores; `lowCount([31,32,1,60,2,3]) === 4`.
- [ ] Teste com o arquivo real, só até o concurso 3099: `frequency[10] === 365`, `frequency[26] === 250`, `popularity` do grupo `5-6` dá `quinaPerMillion` ≈ 3,45 e do `0-1` ≈ 1,38 (tolerância 0,05).
- [ ] Implementar, rodar, commit `feat: estatísticas do histórico`.

### Task 4: Conferência e divisão

**Files:** Create `src/core/settle.ts`, `tests/settle.test.ts`

**Interfaces — Consumes:** `combos`, `priceCents`, `Bolao`, `Draw`. **Produces:**
```ts
quotaValue(costCents: number, totalQuotas: number): { each: number; surplus: number } | null   // each arredonda para cima
type Result =
  | { status: 'pending' }                       // concurso ausente nos dados
  | { status: 'incomplete' }                    // sem participantes ou sem jogos
  | { status: 'done'; hits: number[]; tiers: { t4: number; t5: number; t6: number }; total: number;
      shares: { name: string; cents: number }[]; remainder: number; missingPrize: boolean };
settle(b: Bolao, draws: Draw[]): Result         // missingPrize: acertou faixa cujo valor oficial é 0
```

- [ ] Testes:
```ts
// sorteio 1: [4,5,30,33,41,52], t5.prize=100000, t4.prize=1000
// jogo [4,5,30,33,41,10,11]; cotas Ana 2, Bia 1
expect(r.tiers).toEqual({ t4: 5, t5: 2, t6: 0 });
expect(r.total).toBe(205000);
expect(r.shares).toEqual([{name:'Ana',cents:136666},{name:'Bia',cents:68333}]);
expect(r.remainder).toBe(1);
expect(quotaValue(4200, 0)).toBeNull();
expect(quotaValue(1000, 3)).toEqual({ each: 334, surplus: 2 });
```
Mais: concurso futuro → `pending`; sem pessoas ou sem jogos → `incomplete`; `t5.prize` 0 com acerto → `missingPrize: true`.
- [ ] Implementar, rodar, commit `feat: conferência e divisão do bolão`.

### Task 5: Armazenamento e link

**Files:** Create `src/core/store.ts`, `tests/store.test.ts`

**Interfaces — Consumes:** `Bolao`, `isValidGame`. **Produces:**
```ts
parseBolao(raw: unknown): Bolao | null          // contest inteiro >= 1; quotas inteiro >= 1; jogos válidos
loadAll(s: Storage): Bolao[]
saveAll(s: Storage, list: Bolao[]): boolean     // false se o navegador recusar
exportJson(list: Bolao[]): string
importJson(text: string): Bolao[] | null        // null = arquivo inválido, nada muda
encodeShare(b: Bolao): string                   // base64url de JSON em UTF-8
decodeShare(hash: string): Bolao | null
```

- [ ] Testes: ida e volta com o nome `João 🍀 <img onerror=x>`; `decodeShare` de texto vazio, cortado pela metade, ou com dezena 99 → `null`; `loadAll` com `"{{"` guardado → `[]` sem apagar o valor original (copiar para uma chave de reserva antes do próximo `saveAll`); `saveAll` com `setItem` que lança → `false`; `importJson('[1]')` → `null`.
- [ ] Implementar, rodar, commit `feat: armazenamento local e link de leitura`.

### Task 6: Identidade visual e aba Dados

**Files:** Create `src/styles.css`, `src/ui/shell.ts`, `src/ui/volante.ts`, `src/ui/data.ts`, `src/main.ts`; Test `tests/volante.test.ts`

**Interfaces — Consumes:** `stats.ts`, `Draw`. **Produces:**
```ts
strokePath(n: number, density: number): string   // caminho SVG; determinístico por n; density 0..1
renderVolante(el: HTMLElement, o: { density?: number[]; selected?: Set<number>; onToggle?: (n: number) => void; label: (n: number) => string }): void
renderData(el: HTMLElement, draws: Draw[]): void
startApp(): Promise<void>    // carrega draws.json, abas #dados, #jogo, #bolao e leitura #b=...
```

- [ ] Teste: `strokePath(10, 0.5)` devolve o mesmo texto em duas chamadas, difere de `strokePath(11, 0.5)`, e densidade 1 gera mais traços que densidade 0.
- [ ] Implementar estilos e abas (embaixo no celular, no topo no computador), sem cartões: seções separadas por linhas e picotes.
- [ ] Aba Dados: "Atualizado até o concurso N (data)", volante por frequência com o esperado, atrasos, pares, total de dezenas sorteadas até 31 e acima de 31 (somado de `frequency`), divisão do prêmio. Cada gráfico tem uma frase e alterna com tabela. Fonte dos dados no fim. Se `draws.json` falhar, mensagem de erro no lugar.
- [ ] Verificar no navegador em 360 px e 1280 px: sem rolagem lateral, volante operável por teclado, nada da lista proibida.
- [ ] Commit `feat: identidade visual e painel de dados`.

### Task 7: Aba Meu jogo

**Files:** Create `src/ui/game.ts`

**Interfaces — Consumes:** `renderVolante`, `games.ts`, `lowCount`, `popularity`, `pastHits`. **Produces:** `renderGame(el: HTMLElement, draws: Draw[], onAddToBolao: (nums: number[]) => void): void`

- [ ] Marcar de 6 a 20 (a 21ª é recusada com aviso); mostrar preço, chance "1 em X", dezenas até 31, o grupo correspondente de `popularity` e `pastHits`.
- [ ] Carimbo "vai dividir com mais gente" quando `lowCount / nums.length >= 5/6`, com a frase de que isso não muda a chance de ganhar.
- [ ] Botão "Levar para o bolão".
- [ ] Verificar no navegador: `01-06` mostra R$ 6,00, "1 em 50.063.860" e o carimbo; 7 dezenas mostram R$ 42,00. Commit `feat: avaliador de jogo`.

### Task 8: Aba Bolão e canhoto

**Files:** Create `src/ui/bolao.ts`

**Interfaces — Consumes:** `store.ts`, `settle.ts`, `uniqueCombos`. **Produces:** `renderBolao(el: HTMLElement, draws: Draw[], pending?: number[]): void`, `renderReceipt(el: HTMLElement, b: Bolao | null, draws: Draw[]): void`

- [ ] Criar, editar e excluir (com confirmação) bolões; participantes, cotas, pago, jogos, comprovante; custo, valor da cota, chance do grupo.
- [ ] Antes de gerar o link: avisar cotas não pagas e que quem tiver o link vê os nomes. Baixar e restaurar cópia.
- [ ] Canhoto somente leitura com carimbo "cópia", a frase "o que vale é o comprovante da aposta" e o resultado (`pending`, `incomplete`, `done`, `missingPrize`).
- [ ] Verificar no navegador: bolão do teste da Tarefa 4 no concurso 1; abrir o link em aba sem dados mostra o mesmo; nome `<img onerror=x>` aparece como texto; link cortado mostra mensagem.
- [ ] Commit `feat: organizador de bolão`.

### Task 9: Conferência final

**Files:** Create `README.md`

- [ ] `npx vitest run` e `npm run build`: tudo passa.
- [ ] Percorrer no navegador os três itens de "Pronto quando" do desenho.
- [ ] README: como rodar, fonte dos dados, o que o site não faz, teste pendente do workflow.
- [ ] Commit `docs: README`. Pedir autorização para push e para publicar.
