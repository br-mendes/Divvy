# Divvy | Tabelas antigas em revisão

Inventário de 14/12/2026 para o banco live de homologação. Não autoriza
remoções. Tabela vazia não significa tabela obsoleta. Nenhum dado de usuário
é impresso pela [consulta somente leitura](../supabase/maintenance/inspect-legacy-financial-tables.sql).

| Objeto | Achado | Decisão |
|---|---|---|
| `settlement_proposals` e `settlement_transactions` | Vazias, sem consumidores encontrados no código atual, sem views, publicações ou triggers da aplicação. A segunda referencia a primeira. O fluxo atual usa `divvy_settlement_payments`. | Retiradas no [PR #107](https://github.com/br-mendes/Divvy/pull/107), sem `CASCADE`, com reversão do esquema. |
| `recurring_expenses` | Vazia, mas despesas ainda têm a FK `expenses_recurring_expense_id_fkey`. A recorrência nova usa `divvy_expense_schedules`. | Candidata atual junto da coluna legada, após validação e aprovação. |
| `user_balances` | Vazia e sem consumidor identificado no código atual. | Retirada no [PR #108](https://github.com/br-mendes/Divvy/pull/108); tabelas financeiras ativas preservadas. |
| `user_profiles` | Vazia, mas referenciada por outras tabelas e usada como fallback em APIs. | Preservar. Resolver a compatibilidade antes de discutir remoção. |
| `divvymembers` | Tem dados e rotinas, além de leituras em grupo e despesas. | Preservar. Não confundir com `divvy_members`. |
| `transactions` | Vazia nesta leitura, mas APIs de pagamentos e código de saldos ainda fazem referência ao modelo. | Preservar até aposentar ou migrar os fluxos legados. |
| `payment_method_audit_log` e `audit_logs` | O primeiro tem registros e consumidores; o segundo está vazio. A retenção não foi revisada. | Preservar ambos. Auditoria não é lixo só por estar vazia. |

Antes de remover qualquer candidata, repetir a inspeção e testar tanto a
remoção quanto a restauração do esquema em banco isolado. Conferir jobs,
integrações e logs na janela disponível; a ausência de log não prova
ausência de clientes. Verificar dependências novamente sob bloqueio e
abortar se aparecerem dados ou dependências não previstas. Nenhuma
coluna foi aprovada para retirada neste inventário.

## Lote de liquidação: retirada concluída

O lote contém apenas `public.settlement_transactions` e
`public.settlement_proposals`. Não altera `divvy_settlement_payments`,
a tabela antiga de recorrências, despesas ou os outros objetos do inventário.

1. Após aprovação da revisão, confirmar a versão do site nos dois domínios,
   rodar novamente a inspeção e verificar possíveis clientes externos.
2. Executar o [script manual de retirada](../supabase/maintenance/retire-legacy-settlements.sql)
   no banco live de homologação, fora da cadeia de migrações. Ele exige o
   par completo, bloqueia gravações durante a checagem, recusa dados,
   mudanças observadas de esquema e dependências inesperadas. Remove a
   tabela dependente primeiro, sem `CASCADE`. Se falhar, nenhuma das
   duas é removida.
3. Conferir no catálogo a ausência das duas e a presença da tabela atual de
   acertos. Verificar login e rota de acertos sem sessão. Não registrar uma
   transação no live para testar.
4. Se for preciso reverter, usar o [script de restauração](../supabase/maintenance/restore-legacy-settlements.sql)
   com o proprietário original. Recria apenas o esquema vazio, com sete
   chaves estrangeiras, índices e proteção por linha. Nunca sobrescreve
   uma tabela existente. A reversão do deploy é independente.

Testes descartáveis: dados em qualquer tabela bloqueiam a retirada;
consumidor externo aborta a operação inteira; par vazio pode ser removido
e restaurado, preservando a tabela atual de acertos.

## Lote de saldos: retirada concluída

A tabela legada public.user_balances estava vazia e foi removida no PR #108. O código ativo calcula os
saldos a partir dos lançamentos e não usa essa tabela. A verificação no
catálogo encontrou duas chaves estrangeiras de saída (para user_profiles
e divvies), nenhuma de entrada e nenhuma rotina consumidora. Nas 24 horas
consultadas não houve chamadas REST para a tabela, o que não exclui todo
consumo externo. O [PR #107](https://github.com/br-mendes/Divvy/pull/107)
retirou somente as duas tabelas antigas de liquidação; a tabela atual
divvy_settlement_payments permaneceu intacta.

Depois da aprovação da revisão e da confirmação do deploy, verificar
novamente o banco live de homologação e executar somente a
[retirada manual](../supabase/maintenance/retire-user-balances.sql).
A transação bloqueia a tabela antes de conferir linhas, esquema e
dependências. Não usa CASCADE. O [script inverso](../supabase/maintenance/restore-user-balances.sql)
recria só o esquema vazio, com duas FKs, quatro índices, permissões
originais e RLS sem políticas, sem sobrescrever tabela existente.
Após executar, confirmar a ausência de user_balances e a presença de
despesas, recorrências, grupos, perfis legados e acertos atuais.
Nenhum outro objeto está incluído.

## Lote de recorrência: retirada proposta

No live de homologação, a tabela antiga recurring_expenses está vazia e
nenhuma despesa preenche a coluna recurring_expense_id. A FK entre elas
é o único objeto dependente da coluna encontrado. A recorrência do Divvy
usa divvy_expense_schedules. Não foram observadas referências no código
ativo ou em rotinas do banco, nem requisições explícitas às estruturas
legadas nos logs REST das 24 horas consultadas. Isso não exclui clientes
externos, em especial consultas que pedem todas as colunas.

Após aprovação e verificação do deploy, a
[retirada manual](../supabase/maintenance/retire-legacy-recurrence.sql)
bloqueia ambas as relações por tempo limitado, verifica dados e dependências
e remove somente a coluna legada e a tabela antiga, sem CASCADE. Qualquer
erro reverte as duas alterações. A [reversão](../supabase/maintenance/restore-legacy-recurrence.sql)
recria a estrutura vazia, a coluna opcional e suas restrições, índices e
permissões. Não altera os registros de despesas nem as regras atuais.

## Tratamento de transações antigas

As quatro rotas antigas em /api/payments gravavam em transactions (ou
tentavam payment_transactions, que não existe no ambiente consultado).
O componente BalanceView não tem importadores na versão ativa. A
aplicação atual registra acertos confirmados em
/api/groups/:id/settlements/payments. A API separada
/api/groups/:id/payments não faz parte desta mudança.

No live de homologação, transactions está vazia; não foi identificada
FK de entrada nem rotina que a referencie. Não houve chamadas REST
diretas à tabela na janela de 24 horas consultada. Isso não prova
ausência de consumidores externos. Esta etapa aposenta as quatro
rotas e o componente, mas preserva a tabela: uma retirada futura
exige nova inspeção e aprovação separada. Um consumidor das rotas
antigas receberá HTTP 404 e deve usar o fluxo revisado de acertos;
não há conversão automática de solicitações.

## Próxima retirada: tabela transactions

O [PR #110](https://github.com/br-mendes/Divvy/pull/110) aposentou a API
antiga; o código ativo não referencia a tabela. No catálogo consultado,
transactions está vazia e não tem FK de entrada, rotina consumidora,
trigger próprio ou publicação. Logs REST não mostraram chamadas diretas
na janela consultada, sem garantir ausência de outras integrações.

Após aprovação explícita da revisão e verificação dos domínios, rodar a
[retirada manual](../supabase/maintenance/retire-legacy-transactions.sql).
A checagem usa bloqueio de curta duração, recusa dados ou divergências
e não usa CASCADE. A [reversão](../supabase/maintenance/restore-legacy-transactions.sql)
recria somente a estrutura vazia com as três FKs, cinco índices, grants,
RLS e duas políticas originais. Sem mudança no histórico de acertos
divvy_settlement_payments, nas regras atuais de recorrência ou em despesas.
