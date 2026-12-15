# Filtros, convite e tela de nova senha

- **Despesas:** filtro por categoria em conjunto com a busca textual. As contagens vêm das despesas carregadas no período; o CSV continua abrangendo o período selecionado.
- **Membros:** filtro por função em conjunto com a busca. Os resultados usam somente os membros recebidos pela aba e não alteram papéis.
- **Acertos:** busca por participante, data ou situação na página atual. A paginação e as ações existentes são mantidas.
- **Convites:** botão explícito para selecionar o link e instrução persistente se a cópia automática falhar; nenhuma alteração nas condições do convite.
- **Nova senha:** verificar sessão antes de liberar o formulário, confirmar os dois campos e bloquear envios repetidos. A página de recuperação explica que ainda não envia links. O lote não muda configuração ou envio de e-mail.

Teste com dados fictícios: filtros e contagens, página sem correspondência, paginação, seleção manual do link sem acesso à área de transferência, sessão ausente, senhas diferentes e resposta simulada de atualização. Nenhuma conta real é necessária para os testes. Nenhum recurso pago, mudança de banco ou permissão. Reversão pelo revert do PR.
