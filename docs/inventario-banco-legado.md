# Divvy | Tabelas antigas em revisão

Inventário de 14/12/2026 para o banco live de homologação. Não autoriza
remoções. Tabela vazia não significa tabela obsoleta. Nenhum dado de usuário
é impresso pela [consulta somente leitura](../supabase/maintenance/inspect-legacy-financial-tables.sql).

| Objeto | Achado | Decisão |
|---|---|---|
| `settlement_proposals` e `settlement_transactions` | Vazias, sem consumidores encontrados no código atual, sem views, publicações ou triggers da aplicação. A segunda referencia a primeira. O fluxo atual usa `divvy_settlement_payments`. | Próximo lote candidato: testar remoção conjunta, começando pela dependente, sem `CASCADE`, com reversão do esquema. |
| `recurring_expenses` | Vazia, mas despesas ainda têm a FK `expenses_recurring_expense_id_fkey`. A recorrência nova usa `divvy_expense_schedules`. | Preservar até revisar a coluna antiga, seus consumidores e o histórico das despesas. |
| `user_balances` | Vazia e sem consumidor identificado no código atual. | Segunda candidata, separada do lote de acertos. Validar derivações e clientes externos. |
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

## Lote de liquidação: proposta de retirada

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
