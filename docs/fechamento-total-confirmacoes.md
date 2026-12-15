# Fechamento total com confirmação de cada recebedor

Exemplo: pessoa 1 deve R$ 60 à pessoa 2 e R$ 40 à pessoa 3. Primeiro ela transfere R$ 60 fora do Divvy e registra esse acerto. Apenas a pessoa 2 confirma esse recebimento. Ainda restam R$ 40: o grupo continua aberto. A pessoa 1 registra separadamente o que pagou à pessoa 3. Só depois da confirmação dela, com todos os saldos individuais zerados e sem outro acerto pendente, o proprietário pode concluir o grupo. O Divvy não realiza a transferência nem fecha o grupo automaticamente.

Na conferência, o proprietário vê quantos pagamentos esperam confirmação e quantos integrantes ainda têm saldo diferente de zero. Ações rejeitadas ou canceladas não reduzem a dívida. Mesmo que a soma do grupo seja zero, uma pessoa com débito ou crédito em aberto impede fechar. Não são exigidas transferências artificiais: a regra confere os saldos líquidos calculados para cada membro com pagamentos confirmados pelos recebedores. Projeções de despesas ainda não lançadas não são dívida em aberto.

O resumo da tela não substitui a última conferência. O banco mantém os testes de rateio do PR #138 e valida novamente os pagamentos e saldos na mesma transação que fecha o grupo. Se uma operação financeira concorrente impede a leitura consistente, a tentativa volta sem fechar. Um registro ou decisão de pagamento espera pelo estado do grupo e não altera um grupo já concluído. Os pagamentos já existentes não são reescritos e grupos previamente encerrados não são reabertos automaticamente.

## Publicação e reversão

Instale a migration aditiva `20261215164200_require_confirmed_group_settlement.sql` somente depois da aprovação do commit e com as migrations do PR #138 presentes. O banco não concede novos acessos nem exige novos serviços. Para reversão, reverta o PR da interface e use apenas o [SQL de reversão desta regra](../supabase/maintenance/revert-confirmed-group-settlement.sql) antes de reverter qualquer parte do PR #138. Isso mantém pagamentos, grupos, configurações e a validação original de rateio.

Validação no PostgreSQL descartável: grupo de três pessoas, fechamento bloqueado antes dos pagamentos, após o primeiro informe, depois da primeira confirmação com saldo remanescente, e enquanto o segundo informe estiver pendente. A pessoa errada não confirma em nome do destinatário. Um pagamento pendente impede fechar mesmo com saldo zerado. Após as duas confirmações e o cancelamento de uma pendência avulsa, o grupo fecha sem aceitar novo pagamento.
