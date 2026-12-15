# 15/12/2026 — Busca de grupos, períodos e acertos

Base: [PR #123](https://github.com/br-mendes/Divvy/pull/123).
[Histórico de entregas](historico.md).

- Em **Grupos**, a busca local filtra por nome e descrição, sem
  diferenciar maiúsculas ou acentos. Uma busca sem resultados é diferente
  de não participar de grupos. Falhas de carregamento permitem nova
  tentativa, sem expor respostas internas.
- O **período personalizado** rejeita datas inexistentes e intervalos
  invertidos antes de alterar a URL. A data inicial ou final pode ficar
  em branco, como antes. Os campos refletem atalhos e navegação; o atalho
  ativo é indicado visualmente e para leitores de tela.
- No histórico de **acertos**, uma página posterior vazia orienta a
  voltar para a página anterior sem dizer que todo o histórico está vazio.

Sem mudanças de banco, contratos de API, permissões, operações de escrita
ou custos. Regressões usam dados fictícios. Reversão pelo revert do PR.
