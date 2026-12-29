# Bolão Mega Sena

Site estático com dados da Mega-Sena e organizador de bolão. Não é da Caixa, não vende
apostas nem cotas. Para maiores de 18 anos.

São três abas: **Dados** (frequência, atrasos, pares e ímpares, divisão do prêmio),
**Meu jogo** (preço, chance e desempenho passado de um jogo de 6 a 20 dezenas) e **Bolão**
(cotas, jogos, link de leitura, conferência e divisão).

## Como rodar

Requer Node 22.18 ou mais novo.

```
npm ci            # instala as dependências
npm run dev       # site local, em geral http://localhost:5173
npm test          # testes dos cálculos
npm run build     # confere os tipos e gera o site em dist/
npm run preview   # serve o que está em dist/
```

## Fonte dos dados

`public/data/draws.json` guarda um concurso por linha, com valores em centavos. Os resultados
foram obtidos quase todos pela
[loteriascaixa-api](https://loteriascaixa-api.herokuapp.com/api/megasena), uma cópia pública
não oficial dos dados da Caixa; uma amostra de 5 concursos foi conferida com a Caixa. O script
de atualização tenta primeiro a API das Loterias Caixa e usa a loteriascaixa-api como reserva.
Para atualizar à mão:

```
node scripts/update-draws.ts
```

O script só grava se o resultado passar na validação.

## O que o site não faz

- Não recebe, guarda nem repassa dinheiro, não vende cotas e não faz a aposta. "Pagou" é só
  uma marcação do organizador.
- Não dá palpites nem aponta "números com mais chance": o passado não muda o próximo sorteio.
- Não tem cadastro, senha nem servidor com dados de usuários. Os bolões ficam no navegador do
  organizador; limpar os dados dele apaga tudo (há cópia para baixar e restaurar).
- O link compartilhado é uma cópia de leitura do momento em que foi gerado. Os dados vão depois
  do `#`, que não é enviado ao servidor, mas quem tiver o link vê os nomes. Não dá para cancelar
  um link enviado, e ele não prova que a aposta foi feita: o que vale é o comprovante.
- Não guarda foto do comprovante e não cobre outras loterias.

## Atualização automática (ainda não testada)

O workflow `.github/workflows/update-draws.yml` está configurado para rodar todo dia e também
pode ser disparado à mão. **Ele nunca rodou no GitHub.** O agendamento e o botão de disparo só
funcionam com o arquivo no ramo principal do repositório.

A Caixa pode bloquear os servidores do GitHub. Para conferir, rode o workflow na aba Actions e
leia o log: um aviso `Caixa: HTTP 403` indica bloqueio, e nesse caso o script tenta a API
reserva. Confira também se o commit do robô chegou ao repositório (o workflow precisa de
permissão de escrita).
