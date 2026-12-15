# Rodada de 50 ajustes do Divvy

Base: PR #156, publicado na homologação em modo live no commit
`26d3f55c3101a9fc0c73cbd35b6116f01413016e`. Os itens abaixo são
mudanças de comportamento distintas, não contagem de arquivos ou testes.

## Despesas e rateios

1. Despesas rejeita a resposta da lista quando o grupo não confere ou quando os registros têm identificadores repetidos ou campos textuais inválidos.
2. Despesas e Rateio distinguem sessão encerrada e oferecem voltar ao login mantendo o grupo e período.
3. Despesas distingue acesso revogado de falha temporária e não oferece recarregar uma lista proibida.
4. Os cartões exibem a descrição completa, inclusive quando o texto passa de uma linha.
5. Rateio mostra parcelas reais de R$ 0,00 sem confundi-las com parcelas positivas menores que 0,01%.
6. Rateio também pode ser ordenado do menor para o maior valor.
7. Rateio mostra a parcela registrada da conta atual, mesmo quando a busca oculta esse participante.
8. Nova despesa aceita vírgula decimal nos campos de porcentagem.
9. No rateio por valor, o restante pode ser atribuído ao pagador se a parcela dele ainda estiver em branco.
10. Se um participante do rascunho sai do grupo, o formulário pede revisão antes de salvar e permite retirar só os participantes que saíram.

## Saldos e pagamentos

11. Saldos orienta reautenticação sem abandonar a tela e distingue acesso negado, falha temporária e dados inválidos sem mostrar erros internos.
12. Saldos rejeita uma sugestão que repita o mesmo par pagador–recebedor, evitando instruções duplicadas na tela ou na cópia.
13. A sugestão permite copiar só as transferências exibidas após filtrar um participante, ou copiar a sugestão completa.
14. Se a cópia automática falhar, o texto solicitado recebe foco e fica selecionado para cópia manual.
15. O atalho de saldos para acertos pendentes já abre a aba Pagamentos filtrada pelos pendentes.
16. O histórico de pagamentos filtra as datas pagas de forma inclusiva e avisa quando o intervalo foi invertido.
17. Mudar a busca ou as datas encerra a revisão que poderia ficar escondida pelo filtro.
18. Uma decisão só é confirmada na tela se o recibo devolver o valor, a data e as partes revisadas, além do ID e estado esperados.
19. Se a alteração não for confirmada após falha ou recibo divergente, novas ações aguardam recarga válida e conferência explícita do histórico, sem reenviar nada.
20. O histórico distingue a data do pagamento da data e hora em que ele foi informado no Divvy, quando esse registro estiver disponível.

## Grupos e categorias

21. A conferência de criação mostra a descrição que será enviada, inclusive a indicação quando não há descrição.
22. Uma rejeição de validação confirmada reabre o formulário de criação sem perder os campos preenchidos.
23. Se a sessão expirar na criação, o usuário pode entrar em outra aba e retomar a revisão sem perder o rascunho.
24. O seletor de grupos pagina listas longas e devolve o foco ao indicador da página.
25. O seletor pode atualizar os grupos sem sair da tela, preserva filtros e devolve o foco ao controle apropriado.
26. A listagem principal libera a opção de tentar novamente se demorarem demais para carregar, sem confundir isso com a saída da página.
27. A listagem principal distingue acesso negado de indisponibilidade e oferece retorno ao painel.
28. Arquivar ou desarquivar uma categoria só confirma sucesso com o recibo da categoria, do grupo e da situação solicitada.
29. Ao recarregar categorias manualmente, o foco volta ao botão Recarregar inclusive após uma falha de leitura.
30. Uma alteração de Grupo fixo sem resposta dentro do prazo passa à verificação do valor salvo, em vez de ficar travada ou repetir o envio.

## Pedidos, convites e membros

31. Ordenação do histórico de solicitações por mais recentes ou mais antigas, com datas inválidas no fim.
32. Restauração em um botão da busca, do status e da ordenação das solicitações.
33. Escape cancela a revisão de solicitações e devolve o foco, sem enviar uma decisão.
34. Conferência dos pedidos de remoção identifica quando o histórico registrou outro resultado ou cancelamento, sem reenviar.
35. Conferência do histórico de remoções continua disponível quando apenas a lista de pendências falha.
36. Confirmação de remoção só envia a decisão que corresponde ao pedido e à ação atualmente em revisão.
37. Após gerar um convite, cópia da mensagem completa com o link e seleção manual se a área de transferência falhar.
38. Preparação de outro convite sem fechar o painel e sem conservar o link, QR ou e-mail anteriores.
39. Filtro “Mostrar só meu cadastro” na lista de membros, usando a identidade da sessão.
40. Cópia individual apenas de e-mails exibidos na lista de membros, com retorno claro de falha.

## Comprovantes e perfil

41. Permite filtrar comprovantes atuais ou legados, combinando a origem com nome e tipo de arquivo.
42. Pede confirmação antes de ocultar comprovantes com arquivo ainda não enviado; cancelar preserva a seleção.
43. Mantém acessíveis os filtros após uma atualização que deixe apenas zero ou um comprovante, permitindo limpar o filtro.
44. Permite ordenar comprovantes pelo nome em português, com numeração natural, sem alterar a ordem padrão.
45. Mantém o foco do teclado na ação correspondente quando um link de comprovante fica pronto ou expira.
46. Atualiza o e-mail do perfil ao receber mudança de sessão da mesma conta e descarta mensagens de cópia antigas.
47. Exige revisão inline antes de remover um método de pagamento e devolve o foco ao cancelar.
48. Ao abrir a edição de um método de pagamento, posiciona o foco no tipo cadastrado (Pix ou conta).
49. Preserva bancos já cadastrados fora da lista e não substitui um banco ausente pelo Nubank ao editar.
50. Evita gravar alterações inexistentes em métodos de pagamento, comparando os dados efetivamente enviados.

## Validação e reversão

Os testes da aplicação e do PostgreSQL descartável usam dados fictícios.
Os cenários de navegador não usam sessão, registros nem gravações reais.
A publicação depende da aprovação do commit validado. Não há migração,
mudança de permissões ou contratação de novos serviços nesta rodada.
Para reverter, reverta o PR; não é preciso reverter dados.
