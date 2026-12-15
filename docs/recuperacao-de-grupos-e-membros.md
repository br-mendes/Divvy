# 15/12/2026 — Recuperação no painel, no grupo e nos membros

Base: [PR #122](https://github.com/br-mendes/Divvy/pull/122).
[Histórico anterior](historico.md).

- No painel, somente uma resposta válida pode indicar lista vazia.
  Uma falha tem opção de recarregar; o atalho para login aparece
  quando a sessão não foi reconhecida.
- Na abertura de um grupo, falhas de rede e respostas inválidas
  permitem nova tentativa. Sessão expirada, grupo indisponível e falha
  de leitura têm mensagens próprias. Ações e guias aguardam a confirmação
  do grupo; grupos arquivados não oferecem nova despesa.
- Na lista de membros, uma falha na consulta não se confunde com uma
  lista vazia devolvida pela API. Recarregar faz nova consulta; trocar de
  grupo cancela a consulta anterior. Os nomes das funções são exibidos
  em português.

Sem alterações de API, banco, permissões, armazenamento ou custo.
Regressões usam respostas fictícias. Reversão pelo revert do PR.
