# Grupos unificados, comprovantes e membros

## Uma só lista de grupos

`/dashboard` e `/groups` consultavam a mesma lista e o mesmo resumo financeiro. Mantivemos `/groups` como a tela "Meus grupos", com busca, filtros, ordenação, paginação, resumo mensal e atalhos diretos para Despesas e Saldos. O nome e parte do identificador nos nomes repetidos ajudam a abrir o grupo certo.

- `/dashboard`, `/group` e `/dashboard/divvies` apontam para `/groups` por redirecionamento temporário. O login padrão também vai para `/groups`. Links antigos continuam sujeitos à autenticação.
- Links antigos de um grupo em `/dashboard/divvies/[id]` ou `/divvy/[id]` preservam o grupo, a aba e o período ao redirecionar. A criação e as subpáginas de despesas e saldos em `/dashboard` continuam disponíveis.
- Os filtros modificam a lista, não o total de todos os grupos ativos dos cartões. Uma falha de acesso oferece uma ação local, sem mandar o usuário de volta para a página equivalente.

## Bloco adicional

**Comprovantes:** ordenar os comprovantes pela data registrada, limpar filtros e voltar à busca, fechar uma revisão sem gravar com Escape, consultar o horário de expiração de um link preparado e retirar esse link da tela sem confundir isso com revogação.

**Convites e membros:** cópia manual de e-mail com seleção do valor exibido, foco de volta à busca após limpar, cancelamento de remoção sem manter o motivo digitado, atalho para conferir solicitações após uma resposta incerta sem reenviar a remoção, e proteção contra cliques repetidos ou feedback fora da área ao copiar a orientação de convite.

Sem mudanças de permissões, banco, Storage, regras financeiras ou custo extra. A versão pode ser revertida pelo GitHub e republicada sem migração de dados.
