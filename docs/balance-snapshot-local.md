# Saldos: leitura coerente e histórico de saída

A API de saldos consulta uma única RPC `divvy_balance_snapshot`, instalada depois da
migration de saída com histórico. A função somente lê os dados, usa
`SECURITY INVOKER` e `STABLE` para respeitar as permissões da sessão e
manter o mesmo snapshot PostgreSQL durante toda a leitura. Não existe
fallback para as consultas separadas: versão do banco ausente, erro,
resposta incompleta ou período ambíguo interrompe o cálculo, em vez de indicar
saldo zero.

- Identidades financeiras incluem integrantes atuais e ex-integrantes
  registrados; a reentrada aparece uma única vez, como integrante atual.
  A autorização exige vínculo canônico atual. O ex-integrante não recebe
  acesso de volta por causa do histórico; nomes de perfil só podem aparecer
  para integrantes atuais e respeitam RLS. Sem nome visível, usa-se rótulo
  pela parte inicial do UUID. Não são retornados endereços de e-mail.
- Despesas e rateios são transportados em texto decimal, sem converter
  prematuramente para ponto flutuante. O cálculo existente concilia em
  centavos. Totais cuja antiga representação em reais não conserva os
  centavos são recusados.
- A data civil inicial e final é inclusiva para `DATE` e
  `TIMESTAMP WITHOUT TIME ZONE`. Limites sobre `TIMESTAMPTZ` (ou tipo
  inesperado) são recusados até confirmar a regra civil desse esquema. O
  saldo sem datas continua podendo usar o histórico; acertos confirmados
  só são considerados quando o recurso está ativo **e** as duas datas
  estão vazias. Pendências só são contadas nesse mesmo modo.
- Limites máximos de 1.000 identidades, despesas, acertos confirmados e
  pendências; 20.000 rateios. Retorno acima de qualquer limite não gera
  cálculo parcial. As contagens e escopo são conferidos pelo cliente API.

## Ensaio desta frente

Executar `npm test`, `npm run verify`, `npm run typecheck` e, com
PostgreSQL 17 no PATH, `bash tests/db/balance-snapshot.sh`. Este último
cria cluster local de dados fictícios e remove o cluster ao terminar.

O teste nativo valida a autorização, os limites exatos e +1, as datas
civis, os acertos e as mesmas despesas/rateios/transferências antes da
saída, após a saída e após reentrada de um integrante. A prova de duas
sessões bloqueia o leitor na fase de leitura dos rateios e só então
confirma a escrita concorrente: o primeiro snapshot conserva o par antigo
(99,99/99,99), o posterior obtém o par novo (101,99/101,99). Essa pausa
existe apenas na política do banco de teste; não modifica a função real.

A migration usa o nome versionado `20261225024000_balance_snapshot.sql`
porque a CLI Supabase não estava instalada no ambiente local. Não é uma
migration aplicada ao banco hospedado. Sem acesso a esse banco, ainda é
necessário conferir o esquema real, grants/regras RLS (a função não passa
por cima de regras que ocultarem linhas), a completude das linhas visíveis
por integrantes legítimos e a integração Auth/PostgREST em ambiente de
homologação. Um snapshot SQL coerente não prova que uma política real
incompleta permite ler todos os lançamentos. Nenhum grupo, pagamento,
perfil, anexo ou serviço externo real foi utilizado; nenhum deploy.

Reversão: retornar à revisão de aplicação compatível e remover somente a
nova função `public.divvy_balance_snapshot(uuid,date,date,boolean)` após
confirmar que não há consumidores. Não remover integrantes históricos,
nem reverter ou excluir registros financeiros. O código anterior não
garante coerência de consultas concorrentes.
