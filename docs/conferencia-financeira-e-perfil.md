# 15/12/2026 — Conferência financeira, solicitações e perfil

Base: [PR #125](https://github.com/br-mendes/Divvy/pull/125).
[Histórico de entregas](historico.md).

1. **Despesas:** a lista abre o rateio registrado por participante,
   em centavos, sem editar nem refazer a divisão. Uma divergência entre
   o total registrado e o valor listado orienta a conferir após recarregar.
2. **CSV:** não inicia exportação com período inválido; impede pedido
   duplicado e cancela o download preparado para o filtro anterior.
3. **Saldos:** mostra o período aplicado e explica quando o total não
   desconta acertos. O texto copiado repete esse contexto e o horário da
   sugestão é apresentado no fuso de Brasília.
4. **Solicitações:** erros e indisponibilidade não aparecem como
   histórico vazio. É possível recarregar e respostas antigas são
   descartadas. Nenhuma aprovação ou remoção mudou de contrato.
5. **Perfil:** o menu das áreas autenticadas abre o perfil em vez de
   uma tela de diagnóstico. Uma falha de leitura permite nova tentativa; nome vazio
   ou inalterado não é enviado. A confirmação exige a leitura do nome
   gravado e o e-mail da conta continua somente para leitura. A edição de foto não foi habilitada.

Sem mudanças de APIs, banco, permissões, armazenamento ou custos.
Regressões usam dados fictícios. Reversão pelo revert do PR.
