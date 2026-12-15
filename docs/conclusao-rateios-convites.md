# Conclusão de grupo, conferência de rateios e convites

Base da homologação live: `bc0a5bf0218d436e7e88bb1c30c44688f7a3415e` (PR #150).

- **Conclusão de grupo:** se o envio não trouxer confirmação válida, consultar o grupo por GET sem cache. Se já estiver concluído, mostrar o estado confirmado, sem repetir o POST. Se continuar aberto e a conclusão ainda estiver autorizada, recarregar os saldos antes de permitir novo envio. Se o estado não puder ser confirmado, oferecer nova consulta, nunca novo envio.
- **Rateios de uma despesa:** a busca mostra o subtotal quando retorna parte dos participantes, sem mudar o total da despesa. Uma participação positiva muito pequena não é apresentada como zero. O retorno da ação de copiar é descartado se a seleção mudar nesse meio-tempo.
- **Convites:** modal com título e foco inicial no e-mail, navegação por teclado contida e restauração de foco. Um envio em andamento não pode ser dispensado pelo Escape; uma tentativa incerta leva ao botão de preparar um novo link, sem reenviar automaticamente.

Não há migração, mudança de cálculos, de permissões ou custo adicional. A reversão é por PR de revert na branch de publicação, sem operação no banco. A publicação depende da aprovação explícita do SHA testado.

## Validação

A suíte Node cobre a leitura estrita do estado do grupo, bloqueio de nova tentativa sem confirmação, valores pequenos e subtotais, além das proteções do modal. O pipeline inclui `npm run ci`, PostgreSQL isolado (`npm run test:db`) e smoke HTTP. Os ensaios da interface usam contas, valores e respostas simulados; não enviam convites nem encerram grupos reais.
