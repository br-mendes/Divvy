# Pré-verificação de metadados para a homologação do Divvy

**Referência:** árvore reconciliada `46bab66b6caa8d7b057ca6e952f7b30952feca6e`.
Esta verificação não aplica migrations, não altera políticas ou dados e não
autoriza merge, publicação, migração ou acesso a produção. Execute somente
contra o projeto isolado de homologação previamente autorizado pelo titular.

## Sequência para uma versão candidata

1. Confirme o projeto/organização, a branch de atualização e o SHA que será
   homologado. Use uma conexão administrativa de metadados à **homologação**,
   com TLS/verificação de identidade, sem copiar credenciais para arquivos do
   repositório, comandos, logs ou chat. Configure o serviço de conexão e o
   arquivo de senha privado fora do Git.
2. Antes das sete migrations (em uma réplica isolada compatível), rode:

   ```sh
   psql -X -w -v ON_ERROR_STOP=1 -v phase=before \
     -f supabase/maintenance/reconciled-live-preflight.sql
   ```

3. Exija código de saída zero e `PASS METADADOS before`. Um aviso
   `BLOQUEIO`, erro SQL ou timeout interrompe a homologação. Não contorne um
   bloqueio alterando, apagando ou recriando estruturas. Compare o objeto
   específico com o histórico do ambiente e registre a evidência antes de
   propor uma correção. O relatório identifica somente nomes públicos de
   objetos, colunas, tipos ou funções, não registros.
4. Somente após autorização específica de alteração da **homologação**,
   cópia restaurável e revisão dos respectivos SHAs, aplique as sete migrations
   em ordem. O script de verificação não as executa:

   - `20261225023000_member_departure_history.sql`
   - `20261225024000_balance_snapshot.sql`
   - `20261225024500_expense_csv_snapshot.sql`
   - `20261225025000_guard_archived_financial.sql`
   - `20261225025500_expense_revision.sql`
   - `20261225030000_membership_receipts.sql`
   - `20261225030500_invitation_receipts.sql`

   Confirme também o histórico real de migrations e seus hashes; o script
   inspeciona a definição instalada, não certifica que o ledger de migrations
   do provedor esteja consistente.
5. Rode a mesma verificação na réplica, agora depois das sete:

   ```sh
   psql -X -w -v ON_ERROR_STOP=1 -v phase=after \
     -f supabase/maintenance/reconciled-live-preflight.sql
   ```

   Exija `PASS METADADOS after`. As fases são mutuamente exclusivas para as
   estruturas/definições da candidata. Se só parte das migrations existir,
   bloqueie; não adivinhe quais devem ser reaplicadas.
6. Execute os casos Auth/Google/senha/MFA, permissões reais PostgREST,
   persistência/recebimento, grupo e anexos com contas e registros **sintéticos**
   da homologação. Edição financeira continua desabilitada até aprovação de
   sua fronteira de gravação e rollout. Nenhum resultado da pré-verificação
   equivale a homologação real, implantação ou liberação para produção.

## O que é verificado

- A transação inteira é `READ ONLY, REPEATABLE READ`, com prazo de consulta e
  lock. O SQL não cria funções, tabelas, políticas, índices, usuários ou dados,
  nem chama RPCs de negócio. Lê somente catálogos do PostgreSQL e a flag
  `public=false` do bucket dedicado `expense-attachments` (uma configuração
  de serviço conhecida). Não consulta registros da aplicação, usuários Auth,
  convites, chaves, tokens, descrições, e-mails ou caminhos de objetos.
- Papéis sem superusuário e sem bypass indevido, vínculo do autenticador,
  concessões efetivas, RLS e donos, ausência de ACL de criação, escrita direta
  ou truncamento onde as migrations proíbem. O script exige configuração
  observável de `pgrst.db_schemas` em `pg_db_role_setting` para autenticador/
  banco, não usa o GUC da sessão do operador como se fosse o runtime. Se a
  hospedagem injeta a configuração por outro mecanismo, o resultado **continua
  bloqueado**: confira o Data API e guarde evidência independente do projeto
  correto. Não invente o valor nem altere a configuração para forçar PASS.
  Os schemas `divvy_*_private`, `auth`, `storage` e `vault` não devem estar
  expostos pelo Data API; a Usage privada necessária a wrappers não equivale
  a exposição. Verifique o cache real do PostgREST depois da instalação;
  configuração de catálogo não comprova que o runtime já a carregou.
- Tipos/colunas e chaves únicas canônicas, ausência de alternativos legados não
  conciliados e FKs que apontam para o vínculo atual (inclusive NO ACTION,
  pois pode impedir saída legítima com histórico; cascata/set-null podem
  destruir ou alterar histórico). Categorias exigem também `sortorder`,
  `isarchived` e os nomes canônicos necessários ao RPC de reordenação;
  uma variante antiga que serve a CRUD mas não ao RPC não basta para
  homologação completa. Comprovantes exigem uma família completa de campos.
- Despesas/períodos exigem dias civis `DATE` para o conjunto completo: os
  novos snapshots aceitam civil TIMESTAMP sem fuso, mas o fechamento de
  período e a proteção de Storage anteriores ainda usam `BETWEEN` com
  limites DATE. TIMESTAMP (com ou sem fuso) requer análise própria antes
  de autorizar a cadeia completa; não converta registros automaticamente.
- Assinaturas, corpo e configurações das funções/RPCs previstas, proprietários
  e grants, gatilhos habilitados com definição, políticas RLS conhecidas,
  restrições e chaves/índice parcial do histórico, recibos e revisão.
  Fingerprints MD5 são comparações exatas de definição, **não** assinaturas de
  segurança ou prova semântica de RLS: foram extraídos de replay descartável
  das migrations do repositório em PostgreSQL 17.12; diferenças de formatação
  ou decompilação noutro core podem exigir revisão explícita. A exigência
  de PostgreSQL >=15 não afirma que versões diferentes foram testadas.
- O gate conservador também pode identificar ausência de permissões/grants
  esperadas pelo cliente ou RPCs de manutenção prévios. Não concede nada
  automaticamente. A visibilidade completa sob RLS real, as permissões de
  coluna/grupo com usuários reais de teste, a eventual ausência de registros
  inconsistentes e os efeitos de políticas ou gatilhos adicionais não
  previstos são verificações de homologação separadas. Não há leitura de
  registros para tentar prová-las.

## Prova descartável

`bash tests/db/reconciled-preflight.sh` sobe seu próprio PostgreSQL local
(127.0.0.1, porta 55539, credencial aleatória de teste) e encerra/remove o
cluster ao terminar. A fixture usa somente conteúdo sintético e aplica as
sete migrations exatas nessa réplica. A prova em PostgreSQL 17.12 aceitou
before/after, rejeitou 20 variantes (tipos DATE/timestamp, coluna de categoria,
RLS, exposição ou configuração ausente, relação/FK legada, ACL direta,
fase inadequada, gatilho, modo/ACL RPC, política, índice, histórico/grant,
marcador, TRUNCATE e bucket público) e confirmou novamente o estado válido
após restaurar cada variante. Não confirma o projeto Supabase hospedado.

## Ambiente live existente

Para a divergência específica observada no ambiente live, consulte
[Homologação live no ambiente existente](homologacao-live-ambiente-existente.md).
O script de preflight mantém todas as verificações originais.
