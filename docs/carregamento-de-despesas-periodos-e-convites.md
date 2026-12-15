# 14/12/2026 — Despesas, períodos e convites

Base integrada: `cd6947c` ([PR #120](https://github.com/br-mendes/Divvy/pull/120)).
Branch de publicação: `integrate/all-prs`. [Histórico das entregas anteriores](historico.md).

- **Despesas.** A lista acompanha o grupo e as datas atuais. Trocar o filtro
  cancela a consulta anterior; respostas antigas não substituem o resultado
  correto. Falha e lista vazia continuam distintas. Recarregar e concluir
  uma nova despesa atualizam a lista, sem alterar o formulário de edição.
- **Histórico de períodos.** Falhas de rede e indisponibilidade não são mais
  apresentadas como histórico vazio. A consulta pode ser refeita. Não se
  oferece fechamento enquanto o histórico não estiver disponível.
- **Convites.** O modal usa o mesmo nome que o cabeçalho, inclusive em grupos
  identificados por `title`. A guia não busca o mesmo grupo de novo e explica
  que o link deve ser compartilhado manualmente.

A suíte de regressão usa respostas fictícias para testar falhas, listas vazias,
indisponibilidade e respostas antigas. Não foram ativados recursos nem mudados
banco, APIs, armazenamento, permissões ou custos. A reversão consiste em
reverter o PR e publicar a revisão anterior; não há migração para desfazer.
