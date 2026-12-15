# Bloco de anexos, solicitações e painel

## Comprovantes
1. O cartão da despesa permite consultar comprovantes sob demanda, sem gravar ou excluir arquivos.
2. A lista distingue falta de anexos de falha na consulta, permite recuperar a leitura e não exibe caminhos internos.
3. A abertura usa um link temporário preparado para o comprovante, com nova tentativa e indicação de validade.

## Solicitações
4. Busca por participante ou motivo funciona junto do filtro de status.
5. A aprovação ou rejeição exige revisão do pedido antes de gravar.
6. Uma confirmação inconclusiva pode ser conferida no histórico sem reenviar a decisão.

## Painel
7. O painel filtra grupos por tipo sem alterar o resumo mensal, e o filtro combina com a busca.
8. Cada cartão oferece atalhos para despesas e saldos no grupo correspondente.
9. Ativos e arquivados exibem listas em lotes independentes, sem perder a ordenação ou os filtros.

Sem mudança de API, banco, Storage ou permissões. Os comprovantes usam
as rotas existentes, que continuam exigindo sessão e acesso ao grupo.
A tela não habilita envio ou exclusão de comprovantes. Nos ensaios,
usar apenas arquivos, grupos e solicitações fictícios. Reverter o merge
é suficiente para desfazer a interface; não há migração ou custo novo.
