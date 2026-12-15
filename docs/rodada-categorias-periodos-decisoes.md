# Categorias, períodos, decisões e recorrências

1. A edição de categoria envia somente os campos alterados. Uma renomeação preserva a cor, e uma mudança de cor não reenvia o nome.
2. Fechar períodos exige datas válidas. A interface confirma o registro do período, sem afirmar que todas as despesas foram travadas ou liberadas.
3. Solicitações pedem confirmação e exibem o estado relido após a tentativa, em vez de indicar sucesso só pelo código HTTP.
4. Pedidos de remoção usam o histórico para confirmar a decisão. Uma linha desaparecida da lista de pendentes não comprova a remoção do integrante.
5. Recorrências conferem o registro devolvido para cadastro, pausa e lançamento. Resposta incompleta mantém o formulário e exige conferência antes de novo envio.

O GET de solicitações usa uma coluna de data por vez, com alternativa para a grafia legada. Sem alteração em operações de escrita da API, migrações, dados do banco ou permissões. Os testes não usam contas, grupos ou despesas reais.
