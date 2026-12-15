# Mega bloco: quinze melhorias no Divvy

## Despesas
1. Nova despesa sugere a data civil de Brasília, mesmo quando o dispositivo está em outro fuso.
2. Rateio manual aceita valores no formato brasileiro e informa quanto falta ou sobra para fechar o total.
3. Rateio igual tem seleção em lote, limpeza e contagem dos participantes.

## Períodos e saldos
4. Reaplique as datas de um período do histórico sem fechar ou reabrir registros.
5. Filtre os cartões de saldo por crédito, débito ou saldo zero. A sugestão usa o grupo inteiro e não muda.
6. Valores dos cartões usam separador de milhar, vírgula decimal e sinal explícito para os ajustes de acerto.

## Grupos
7. O painel busca grupos por nome ou descrição, incluindo grupos arquivados.
8. Os atalhos do painel se reorganizam em telas estreitas e cada ação é um único alvo para teclado.
9. Os cartões da lista usam data válida no horário de Brasília e ocultam contagens inválidas de membros.

## Solicitações
10. Filtre e conte solicitações no histórico por situação.
11. O histórico apresenta solicitante, alvo, motivo e horário de Brasília quando disponíveis.
12. A decisão de remoção pede confirmação inline, com nota opcional; cancelar não envia nada.

## Recorrências
13. Busque recorrências por descrição ou categoria, em conjunto com o filtro de situação.
14. Busque participantes na criação sem perder a seleção dos que estão ocultos.
15. Confira a prévia do rateio em reais, inclusive a distribuição quando sobram centavos.

Sem alterações nas APIs, banco, permissões ou dependências. Nenhum recurso pago. O revert do PR desfaz o bloco sem migração. As simulações usam dados fictícios; não são feitas alterações em contas reais.
