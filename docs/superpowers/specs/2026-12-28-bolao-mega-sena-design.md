# Bolão Mega Sena: desenho do site

Data: 28/12/2026. Situação: aguardando aprovação.

## Para que serve
Um site de utilidade pública que mostra o que o histórico da Mega-Sena diz (e o que não diz) e ajuda um grupo de amigos a organizar um bolão. Ele ganha confiança com dados honestos; venda, se houver, fica para depois.

## O que entra na primeira versão

### 1. Painel de dados
- Frequência de cada dezena, comparada com a média esperada.
- Atraso de cada dezena (há quantos concursos não sai).
- Distribuição de pares e ímpares, e de dezenas até 31 e acima de 31.
- Data e número do último concurso incluído, sempre visíveis.
- Aviso ao lado dos gráficos: o passado não muda a chance do próximo sorteio.

### 2. Avaliador de jogo
- A pessoa marca de 6 a 20 dezenas.
- Mostra preço (R$ 6,00 por combinação de 6) e chance de sena (combinações ÷ 50.063.860).
- Mostra quantas dezenas são até 31 e o que isso significou no histórico para a divisão do prêmio: ganhadores da quina por R$ 1 milhão arrecadado e prêmio médio da quina, agrupados por quantas das dezenas sorteadas eram até 31. Deixa claro que isso mede os sorteios passados, não o jogo da pessoa, e que não aumenta a chance de ganhar.
- Mostra quantas vezes aquele jogo teria feito quadra, quina ou sena no passado.

### 3. Organizador de bolão
- O organizador cria o bolão: nome, concurso, participantes, cotas de cada um, quem já pagou (só uma marcação), jogos e número do comprovante.
- Soma o custo dos jogos, calcula o valor da cota e a chance do grupo (sem contar combinações repetidas duas vezes).
- Gera um link somente para leitura, para mandar ao grupo.
- Guarda vários bolões no navegador e permite baixar e restaurar uma cópia, porque limpar o navegador apaga tudo.
- Escolha do Claude: a divisão considera todas as cotas listadas; a marcação de pagamento é só informativa, e o organizador é avisado de cotas não pagas antes de compartilhar.
- Depois do sorteio: confere todos os jogos, inclusive os de 7 ou mais dezenas, soma os prêmios pelos valores oficiais e divide por cota. Centavos que sobram aparecem separados.

## Direção visual (proposta, a partir das referências)

| Referência | O que aproveitar |
|---|---|
| [Plausible](https://plausible.io/plausible.io) | Tema escuro, faixa de números no topo, um gráfico principal, listas em blocos |
| [Our World in Data](https://ourworldindata.org/grapher/life-expectancy) | Uma frase explicando cada gráfico, alternar gráfico e tabela, fonte dos dados à vista |
| [Resultado Mega](https://resultadomega.com.br/estatisticas/) | Grade das 60 dezenas colorida pela frequência, comparada com o esperado ao acaso |
| [Tricount](https://tricount.com) e [Splid](https://splid.app) | Uma ação clara por tela, linguagem simples, cara de aplicativo no celular |
| [BolãoCerto](https://www.bolaocerto.app.br/) | Texto claro de que não é da Caixa e não vende apostas (em rodapé e no bolão, sem janela que trava a entrada) |

Estrutura: três abas (**Dados**, **Meu jogo**, **Bolão**), embaixo no celular e no topo no computador.

```
Bolão Mega Sena            [Dados] [Meu jogo] [Bolão]
Atualizado até o concurso 3099 (15/12/2026)
| 3.099 sorteios | mais saiu: 10 | mais atrasada: .. |
+------------- volante 01-60 (cor = frequência) ----+
  "Sob puro acaso cada dezena sairia cerca de 310 vezes."
[ Atrasos ]                 [ Divisão do prêmio ]
```

O diferencial fica em destaque: o alerta de "vai dividir com muita gente?" e o bolão, porque painéis de frequência já existem.

### Identidade própria (exigência da aprovação: nada com cara de site genérico feito por IA)

A ideia é o **volante marcado à mão sobre papel carbono**. Mantém o tema escuro, as três abas e o conteúdo aprovados.

- **Peça central:** a grade de 60 dezenas, desenhada como um volante próprio (sem copiar o da Caixa). Cada marca é um traço de caneta em SVG, irregular e sempre igual para a mesma dezena. A frequência aparece na densidade do risco.
- **Cores:** carbono `#12141F` (fundo), papel `#E9E4D4` (texto), carimbo `#E4572E` (alerta e ação), marca-texto `#F2C14E` (destaque).
- **Letras:** Barlow Condensed nos títulos, IBM Plex Mono nos números, hospedadas no próprio site.
- **Bolão:** o link de leitura parece um canhoto destacável, com picote e carimbo "cópia".
- **Texto:** frases diretas com números reais, por exemplo "A 10 saiu 365 vezes. O acaso daria 310."
- **Proibido:** gradientes, efeito de vidro, brilho neon, emojis como ícones, grade de cartões arredondados iguais, chamada de propaganda ("o melhor", "revolucione"), fontes Inter ou Roboto, roxo como cor de marca.

Um site sempre pode ser copiado; o que se busca é que este seja reconhecível.

## Fora desta versão
- Receber, guardar ou repassar dinheiro; vender cotas; tarifa do site.
- Cadastro, senha e servidor com dados de usuários.
- "Palpites" ou "números com mais chance".
- Anúncios, recursos pagos, parceria com lotérica, outras loterias.
- Envio da foto do comprovante pelo site (o organizador manda no grupo).

## Regras que não podem ser quebradas
- O site diz que não é da Caixa, não vende apostas e é para maiores de 18 anos.
- O dinheiro nunca passa pelo site.
- Se os dados estiverem desatualizados ou o resultado ainda não tiver saído, o site mostra isso e não calcula prêmio.
- Os nomes ficam no navegador do organizador. No link compartilhado, vão na parte depois do `#`, que não é enviada ao servidor. Quem tiver o link vê os nomes, e o site avisa isso.
- O link é uma cópia do momento em que foi gerado. Quem vale é o comprovante da aposta.

## Caminhos considerados
| Caminho | Ganha | Perde |
|---|---|---|
| **Site sem servidor, dados no navegador (escolha do Claude)** | Quase sem custo, sem senhas, pouca responsabilidade sobre dados pessoais | O bolão fica em um aparelho; amigos só leem |
| Site com contas e banco de dados (Supabase) | Amigos entram, confirmam presença, histórico em qualquer aparelho | Login, privacidade (LGPD) e manutenção |
| Planilha modelo | Pronta em horas | Não é um site de utilidade pública |

## Como funciona por dentro
- TypeScript com Vite, sem framework pesado; testes com Vitest nos cálculos (estatísticas, preço, conferência, divisão).
- Os sorteios ficam em um arquivo no repositório. Uma tarefa automática no GitHub o atualiza depois de cada sorteio a partir da Caixa e valida: 6 dezenas diferentes de 1 a 60 e concursos em sequência. Se falhar, mantém o arquivo anterior.
- Risco a testar primeiro: a Caixa pode bloquear os servidores do GitHub. Alternativa: a API pública `loteriascaixa-api`, usada na análise inicial.
- Hospedagem na Vercel. Colocar no ar é um passo à parte, com autorização.
- Funciona bem no celular.

## Pronto quando
- O painel bate com o histórico oficial em uma amostra de concursos.
- Um bolão de teste com jogo de 7 dezenas é conferido e dividido corretamente contra um concurso passado.
- Abrir o link em outro aparelho mostra o mesmo bolão.

## Fica a critério de quem constrói
Detalhes visuais dentro da direção acima, organização do código, biblioteca de gráficos.
