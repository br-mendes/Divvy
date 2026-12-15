# 15 melhorias após o fechamento com confirmações

O lote parte do PR #139 publicado. Não altera contratos de API, cálculos
financeiros, banco de dados, permissões ou flags. O fechamento continua
sujeito às validações já ativas no servidor e no banco.

## Grupos
1. O resumo abre a lista de ativos, reinicia busca e paginação e foca a lista.
2. A dívida mensal pode ser detalhada por grupo com saldo e previsão daquele mês separados.
3. A recuperação repete a consulta que falhou ou reconcilia as duas fontes se os grupos divergirem, sem mostrar um total parcial.

## Pagamentos
4. Antes de registrar o pagamento externo, a pessoa revisa destinatário, valor e data.
5. Uma pendência identifica quem precisa confirmar e explica o efeito no saldo.
6. Antes de confirmar, rejeitar ou cancelar, a pessoa revisa qual pagamento será afetado.

## Saldos
7. O modo por período permite voltar ao saldo geral preservando os outros parâmetros.
8. A lista pode ser ordenada por maior valor absoluto ou por nome, sem alterar os cálculos.
9. Despesas pagas, cota e ajustes confirmados são identificados separadamente no cartão de cada pessoa.

## Recorrências
10. A previsão pós-fechamento pode ser filtrada por pessoa e mostra seu subtotal.
11. O valor por vencimento é identificado como previsão, não como dívida já lançada; regras indisponíveis não aparecem como prontas.
12. Em falha/atualização, a última lista válida permanece disponível em modo somente leitura, identificada como potencialmente desatualizada.

## Fechamento
13. A revisão detalha quem ainda deve ou tem a receber, em valores individuais.
14. Os atalhos levam ao saldo em aberto ou, após uma recusa, à revisão de despesas e rateios.
15. A revisão recebe foco ao abrir e devolve o foco ao botão ao sair sem concluir.

## Teste e operação

Exercitar os cenários com dados fictícios, incluindo respostas parciais,
pendências por recebedor e valores em centavos. Rodar `npm run ci`,
`npm run test:db` e os testes de interface. Nenhuma ação envia dinheiro.
Publicar só após aprovação do SHA. Para reverter, reverter o merge
deste lote e validar a Vercel; não há migração para desfazer.
