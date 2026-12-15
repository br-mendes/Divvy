# Criação de grupos, atalhos e categorias

Rodada após a unificação de Meus grupos no [PR #160](https://github.com/br-mendes/Divvy/pull/160), a partir do commit `0a958be`.

## Criar grupo

1. O endereço antigo `/dashboard/new` abre o formulário atual e conserva os parâmetros do favorito. Não há uma segunda versão do formulário enviando dados.
2. Escape volta da revisão ao campo de nome sem criar o grupo.
3. O botão Voltar pede confirmação antes de descartar dados digitados; escolher ficar mantém o rascunho.
4. Ao escolher Casa, a opção Grupo fixo que deixa de aparecer é limpa. Grupos Casa continuam aptos a recorrências segundo as regras existentes.
5. Se a criação não responder no prazo, o resultado fica como não confirmado. A interface orienta conferir Meus grupos e não repete o envio.

## Atalhos de despesas e saldos

6. Grupos com nomes iguais ou muito semelhantes pela grafia sem acentos ficam distinguíveis pelo ID abreviado.
7. A busca aceita prefixos de ID, além de nome e descrição, respeitando os grupos já elegíveis no atalho.
8. A tela explica se a próxima etapa é lançar, consultar despesas ou consultar saldos e mostra o tipo do grupo.
9. A lista sempre informa qual intervalo de resultados está exibindo, mesmo sem filtros.
10. Falta de permissão e falha de carregamento têm mensagens diferentes; a conferência pode ser repetida sem perder os filtros.

## Categorias

11. As listas distinguem categorias ativas e arquivadas e mostram contagens, inclusive quando a busca filtra algumas.
12. Arquivar passa por confirmação própria. A exclusão tem texto distinto e explica quando arquivar é a alternativa reversível.
13. Após arquivar, o atalho leva à categoria na lista arquivada; a aplicação não confunde ocultar da lista ativa com excluir.
14. Quando a ação já confirmada muda a lista, a interface direciona o foco para o registro relevante ou para a busca.
15. Limpar a busca devolve o foco ao campo de pesquisa.

Sem mudança no banco, no Storage, nas permissões nem nas regras financeiras. Para reverter, reverta o PR e republique. A validação usa apenas grupos e valores fictícios.
