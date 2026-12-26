# Solicitações de remoção e rotas sem implementação (candidata local)

## Contrato

A solicitação de remoção por um integrante atual de outro integrante atual só
é confirmada quando o banco devolve um registro canônico, ainda pendente, com
o solicitante, grupo, alvo e tipo esperados e `receipt_verified=true`. O
gatilho estabelece a marca em inserções autenticadas válidas, usando o guard
e a serialização da migração de saída de integrante; inserções administrativas
sem identidade da sessão não recebem essa marca. A nova leitura de recibo
só mostra ao solicitante o próprio pedido pendente e verificado. Administradores
continuam lendo os pedidos existentes, sem promover, apagar ou migrar
duplicatas históricas de procedência desconhecida.

Um índice parcial impede duas solicitações verificadas pendentes para a mesma
trinca grupo/solicitante/alvo (23505 → HTTP 409). Pedidos históricos não são
recibos novos; podem continuar bloqueando saídas conforme a regra da migração
de saída. Nenhuma rotina exclui integrantes ou concede privilégios além do
contrato dessa operação. A rejeição por administrador confere o registro
efetivamente atualizado, exige que ainda fosse pendente e não se apresenta
como sucesso em caso de zero linhas. A aprovação e remoção administrativa
permanecem indisponíveis.

Os helpers `is_divvy_member` e `is_divvy_admin_or_creator` já foram substituídos
pela migração de saída. Mantê-los sem duplicação: as chamadas se limitam à
identidade autenticada e ao vínculo canônico, sem consultar vínculo histórico
ou espelho para outro usuário.

Dez antigas rotas sem operação passam a responder 501, mensagem em português
e `Cache-Control: private, no-store`, independentemente de chave de serviço.
Elas não executam exclusão da conta, consultas financeiras ou globais,
remoção de integrante nem operações de convites. A página administrativa global
de solicitações era o único consumidor ativo encontrado nesse conjunto; não
mostra mais um resultado vazio fictício. `DangerZone` sem consumidores ativos
também não promete remoção coletiva ou exclusão da conta. O canal de
privacidade informado é contato@divvyapp.online. Os caminhos de convite,
saldo, solicitações dentro dos grupos e saída própria implementados não são
substituídos por essas rotas antigas.

## Verificação e publicação

- Base local: árvore `ff0eabd51ce5532ab65940dfcf64a2d556a39db4`.
- Aplique `20261225023000_member_departure_history.sql` antes de
  `20261225030000_membership_receipts.sql`. A criação do arquivo SQL seguiu
  o formato do repositório; a CLI Supabase não estava instalada no ambiente
  de teste. Não aplicar em produção nesta fase.
- `bash tests/db/membership-receipts.sh` usa PostgreSQL 17 descartável e
  dados sintéticos. Reproduz a recusa original do INSERT RETURNING, preserva
  legado, prova a unicidade sequencial/concorrente (duas sessões), rejeita
  marcadores forjados, confere visibilidade por integrante/admin/externo,
  rejeita acesso por espelho obsoleto, compara recepção da rejeição e retirada
  de acesso após saída, sem apagar o histórico.
- Os testes Node `tests/group-removal-containment.test.mjs`,
  `tests/member-removal.test.mjs` e
  `tests/member-removal-recheck.test.mjs` simulam o contrato API e componente.
  Testam todos os cinco métodos das rotas indisponíveis com/sem chave fictícia,
  falhas de transporte, recibos divergentes e leitura de confirmação.

A homologação PostgreSQL não substitui a verificação real das grants,
políticas e schema do projeto Supabase, Auth/PostgREST e navegador.
Se a migração não estiver instalada, o API novo deve falhar fechado em vez de
fabricar um recibo. O índice deliberadamente não deduplica ou certifica
legado. Preservar a migration e registros; em falha interromper a exposição
dos caminhos afetados e revisar o estado antes de retentar. Nenhuma conta,
convite, histórico financeiro, e-mail, deploy ou dados reais foram alterados.
