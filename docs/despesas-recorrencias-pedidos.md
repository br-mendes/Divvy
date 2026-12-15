# Despesas, recorrências e pedidos no Divvy

A rodada parte do PR #155 já publicado na homologação em modo live, no
commit `c9d1f1a10b5e110928eff7187a6dcac3257987eb`. Os ensaios usam
valores e identidades fictícias, sem sessão nem escrita no site live.

## O que mudou

- **Despesas do grupo:** valor mínimo e máximo opcionais e inclusivos,
  combinados com os filtros já existentes. O filtro compara centavos,
  preserva a última faixa válida quando a nova for inválida e atualiza
  a lista e seus subtotais. Não muda o período nem o CSV.
- **Recorrências:** revisão mostra valor, vencimento e quantidade de
  participantes antes de lançar. Se uma atualização da lista revelar
  mudança relevante, é preciso revisar de novo antes de confirmar.
  Cancelar não envia nenhuma operação. O lançamento não transfere dinheiro.
- **Pedidos do grupo:** a conferência de uma decisão incerta lê o histórico
  sem reenviar o pedido. Se já houver outro desfecho registrado, informa
  a divergência em vez de atribuí-la à tentativa anterior.

Os ajustes não mudam o banco, regras financeiras, serviços contratados
ou permissões. Para reverter, reverta o PR; não há migração de dados.

## Edição de despesas: por que continua desativada na interface

O formulário legado de edição não é usado pela tela ativa. A operação
existente substitui o rateio completo, mas não recebe a versão que foi
carregada pelo usuário. Se duas pessoas abrirem a mesma despesa, salvar
a segunda edição pode sobrescrever a primeira sem aviso. Um aviso no
formulário, sem verificação junto da gravação, não resolve isso.

Para ligar a edição com segurança: carregar a despesa e seu rateio exato
em centavos, validar que os dados são do mesmo grupo, e só gravar se a
versão persistida ainda for a que o usuário carregou. No conflito,
preservar o rascunho e oferecer a versão atual, sem sobrescrever nem
reenviar automaticamente. Verificar em ambiente isolado: duas edições
concorrentes, rateio desigual com centavos residuais, comprovantes
associados, períodos fechados e perfis de acesso permitidos e negados.
