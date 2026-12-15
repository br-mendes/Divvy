# PR #146 — segundo bloco: consultas e revisão de dados

Este lote acrescenta 15 mudanças aos [15 ajustes do primeiro bloco](mega-bloco-15-organizacao-acertos.md), na mesma branch.

## Convites
1. Antes de abrir o formulário, identifica o grupo de destino e explica validade, compartilhamento e reemissão do link.
2. Ao fechar o convite, devolve o foco ao botão que abriu o formulário.
3. Permite copiar uma orientação genérica de convite, sem incluir e-mail nem link, com alternativa para cópia manual.

## Períodos
4. Distingue datas digitadas do período aplicado e permite voltar às datas válidas sem navegar.
5. Permite inverter a ordem das datas de início no histórico sem mexer nos filtros.
6. Mostra a data e a hora do fechamento em Brasília quando há informação válida para um período fechado.

## Rateios
7. Busca participantes por nome, sem distinção de acentos, preservando os totais do rateio.
8. Permite ocultar os percentuais aproximados, mantendo os valores em reais.
9. Copia somente os participantes e as colunas exibidos, com orientação se a área de transferência não estiver disponível.

## Saldos
10. Busca participantes pelo nome ou e-mail, combinada com o filtro de saldo.
11. Exibe no filtro as contagens por tipo de saldo entre os resultados da busca.
12. Distingue um grupo sem participantes de uma busca ou filtro sem resultado.

## Perfil
13. Mostra a quantidade de caracteres do nome efetivamente editado, sem contar espaços externos.
14. Pede o aviso nativo do navegador ao fechar ou recarregar a página com nome não salvo. A exibição depende do navegador; não altera o logout nem grava o rascunho.
15. Após confirmar que uma gravação ficou inconclusiva, a conferência somente por leitura atualiza a referência ao nome real exibido na conta; o rascunho continua editável.

O bloco não modifica banco, permissões, regras de cálculo ou custos. Não envia mensagens, convites ou pagamentos de verdade durante os testes. O fluxo pode ser revertido pelo merge único do PR, sem operação no banco.
