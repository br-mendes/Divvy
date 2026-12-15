# Despesas, recorrências e períodos

A rodada parte da homologação em modo live do [PR #157](https://github.com/br-mendes/Divvy/pull/157), no commit `d9876ec`. As mudanças não alteram pagamentos, cálculo de rateios, permissões ou regras do banco.

## Despesas e rateios

1. A lista oferece ordem por data mais recente, sem reordenar empates nem converter datas civis para o fuso do navegador.
2. Limpar a busca ou os filtros devolve o foco ao respectivo campo de busca.
3. É possível consultar o rateio salvo quando o total da despesa está indisponível. Nesse caso não se afirma que o rateio confere; quando o total existe, a comparação usa os centavos exatos.
4. O rateio distingue não ter parcela registrada de ter uma parcela de R$ 0,00.
5. Se a cópia automática falhar, há um campo selecionável com o mesmo texto das parcelas exibidas.

## Recorrências

6. Os filtros separam o que já venceu e o que vence hoje, além da visão combinada de lançamentos prontos.
7. A categoria aparece no cartão e pode ser filtrada em conjunto com busca e status.
8. Um controle limpa busca e filtros, preserva a ordenação e devolve o foco à busca.
9. Uma resposta com regras ou participantes duplicados não substitui a última leitura válida.
10. Escape cancela a revisão de lançamento sem enviar a operação.

## Fechamento e histórico de períodos

11. A revisão lista as datas dos outros períodos já fechados que se sobrepõem ao intervalo.
12. Um atalho usa o mês do intervalo selecionado quando ele cabe em um único mês.
13. Status e mês podem ser limpos juntos sem trocar a ordenação, com ou sem resultados.
14. Escape cancela a revisão e devolve o foco sem fechar ou reabrir o período.
15. A reabertura só é confirmada na interface quando ID, status e datas conferem. Um recibo divergente exige conferência por leitura, sem reenviar a alteração.

## Validação e reversão

Os testes usam grupos, usuários e valores fictícios. A rodada não requer migração, recurso pago ou mudança no Storage. A edição de despesas continua fora do escopo: conferir o rateio não habilita a substituição de parcelas. Para reverter, reverta o PR e republique o aplicativo; não há migração de dados a desfazer.
