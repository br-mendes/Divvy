# Painel, acertos e conclusão de grupos

Rodada preparada a partir do [PR #158](https://github.com/br-mendes/Divvy/pull/158), no commit `3b490f7`. A consulta e a apresentação mudam; o cálculo das obrigações, os critérios para concluir um grupo e a autorização para registrar ou decidir um pagamento continuam iguais.

## Painel de grupos

1. Filtrar entre todos, ativos e arquivados em conjunto com nome, descrição e tipo.
2. Abrir a lista de ativos a partir do cartão, sem herdar filtros antigos; o foco vai para o título da lista.
3. Ver quantos grupos correspondem aos filtros e distinguir essa lista do total dos cartões, que continua abrangendo todos os grupos ativos.
4. Voltar à busca ao limpar a pesquisa ou todos os filtros.
5. Atualizar os grupos sem carregar outra página, descartando leituras obsoletas e devolvendo o foco ao painel.

## Acertos

6. Distinguir quem registrou o pagamento, o destinatário informado, a data do pagamento e as datas de registro ou decisão, sem tratar pendências como confirmação.
7. Ordenar os registros da página por data do pagamento ou por valor, preservando a ordem entre empates.
8. Ver a quantidade de registros da página mesmo sem busca e identificar que avançar carrega outra página, não uma ordenação global.
9. Limpar os filtros locais do histórico, manter a ordenação escolhida e voltar à busca.
10. Usar Escape para fechar uma revisão ou voltar à edição do informe, sem enviar a operação.

## Conclusão de grupo

11. Distinguir sessão expirada, falta de acesso e falha de leitura antes de liberar a conclusão.
12. Separar as duas condições de encerramento, pagamentos ainda não confirmados e saldos em aberto, com atalho direto para os pagamentos pendentes.
13. Conferir valores em aberto por participante em ordem de maior valor absoluto, sem mudar os centavos.
14. Fechar a revisão com Escape e devolver o foco, sem enviar uma gravação.
15. Ao filtrar a previsão de um grupo concluído por mês, abrir o detalhamento do mês selecionado.

## Validação e reversão

Os testes usam grupos, pessoas e valores fictícios. Não há migração, alteração de dados, permissão nova nem custo adicional. A etapa de conferência de uma operação de resultado incerto continua sendo somente leitura. A reversão consiste em reverter o PR e republicar o aplicativo.
