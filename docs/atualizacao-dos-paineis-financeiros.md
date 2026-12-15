# Acertos, saldos e despesas recorrentes
- Acertos só exibem sucesso com confirmação do registro retornada pela API. Após um novo registro, o histórico volta para a página mais recente; falhas de consulta bloqueiam novas ações até a atualização.
- Recorrências preservam a lista durante a atualização, mas só liberam lançamento, pausa e cadastro quando a leitura retorna dados atuais. Uma falha de leitura não apaga a confirmação de uma operação concluída.
- Saldos permitem tentar novamente no próprio painel, cancelam a consulta quando grupo ou período muda e não confundem erro com lista vazia.
- Sem mudanças de banco, permissões, flags ou custos. A reversão usa o deploy anterior. Os testes usam dados sintéticos.
- [Histórico de atualizações anteriores](historico.md)
