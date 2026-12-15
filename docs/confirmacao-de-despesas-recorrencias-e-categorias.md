# 15/12/2026 — Confirmação de despesas, recorrências e categorias

Base: [PR #124](https://github.com/br-mendes/Divvy/pull/124).
[Histórico de entregas](historico.md).

- **Nova despesa.** O formulário do grupo só informa sucesso quando a API
  confirma o registro no grupo esperado. Uma rejeição de validação permite
  corrigir os campos. Uma resposta incerta, inclusive perda de conexão,
  impede o reenvio naquele formulário e oferece **Fechar e conferir**,
  que atualiza a lista sem filtro de data. Isso reduz o risco de duplicar
  a despesa; não acrescenta deduplicação no servidor.
- **Recorrências.** Respostas incompletas não quebram o painel. A última
  lista válida é preservada e a consulta pode ser repetida.
- **Categorias.** Campos de criação e edição têm nomes acessíveis e
  Enter não envia o formulário durante a composição de texto.

Sem mudança de APIs, permissões, banco, armazenamento ou custos. Testes
usam dados fictícios. Reversão: revert do PR e publicação da versão anterior.
