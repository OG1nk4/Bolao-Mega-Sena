# Bolão Mega Sena

Site estático com dados da Mega-Sena e organizador de bolão. Não é da Caixa, não vende
apostas nem cotas. Para maiores de 18 anos.

## Histórico de sorteios

`public/data/draws.json` guarda um concurso por linha, com valores em centavos.

```
node scripts/update-draws.ts
```

Requer Node 22.18 ou mais novo. O script usa a API da Caixa e, como reserva, a
[loteriascaixa-api](https://loteriascaixa-api.herokuapp.com/api/megasena), que não é oficial.
Só grava se o resultado passar na validação.

O workflow `update-draws.yml` roda todo dia e também pode ser disparado à mão.

**Ainda não testado:** a Caixa pode bloquear os servidores do GitHub. Isso só dá para
conferir depois do primeiro push, rodando o workflow na aba Actions e olhando o log
(um aviso `Caixa: HTTP 403` indica bloqueio; nesse caso o script usa a API reserva).
