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
