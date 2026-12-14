# Divvy | Recuperação e gravação de despesas

## Estado e ordem de implantação

Esta alteração depende da função SQL divvy_save_expense. Não publicar a aplicação antes de homologar a migration 20261212160000_atomic_expenses.sql. A função é SECURITY INVOKER, usa a identidade do Supabase e respeita as políticas do solicitante. O formulário e as rotas de gravação de despesas por grupo enviam todos os participantes, inclusive na edição. Integrações que faziam PUT parcial precisam enviar o rateio completo. A função serializa edições da mesma despesa e verifica bloqueios e períodos fechados. A última edição válida prevalece. Não há deduplicação automática de envios repetidos de criação.

1. Criar cópias privadas e ensaiar a recuperação. O banco de produção e os arquivos não são usados na integração contínua.
2. Executar supabase/reconcile_members.sql em modo leitura. Conferir diferenças com os responsáveis. O caminho de escrita exige vínculo em divvy_members, inclusive para quem criou o grupo. Não copiar permissões automaticamente de divvymembers. Conciliar perfis por UUID com o cadastro de Auth. Não usar o e-mail para unir contas.
3. Em uma réplica isolada, aplicar a migration e conferir políticas e triggers com um membro, um administrador, um usuário removido e outro grupo. Confirmar visibilidade dos participantes pelo usuário que edita. Se a política impedir a leitura dos demais integrantes, a operação deve ser interrompida. Não trocar a função para SECURITY DEFINER como atalho.
4. Testar nova despesa, edição, período fechado, pagamento, anexos e convite. Validar os totais antes e depois. Homologar login por senha e Google. A migration não altera registros antigos.
5. Após homologação e cópia válida, aplicar a migration antes de publicar a aplicação. Se a aplicação regredir, retirar a versão publicada e preservar os registros. Não executar scripts de limpeza ou recriação do esquema para reverter o deploy.

## Ensaio local

Usar Node 24, Bash, OpenSSL e PostgreSQL 17 com binários de servidor e cliente no PATH. Rodar sem root. A porta local 55483 deve estar livre. O comando npm run test:db cria um cluster temporário com autenticação por senha, usa dados fictícios e o remove ao terminar. O teste força falha na inserção depois de remover as divisões, confere a reversão, verifica acesso entre grupos, rejeita totais inválidos e restaura um arquivo autenticado em outro banco. As políticas de teste não reproduzem integralmente a produção.

```sh
npm ci --ignore-scripts
npm test
npm run typecheck
npm run test:db
```

## Cópias privadas

Usar diretório local cifrado, fora do Git, e espaço temporário protegido. Separar a chave dos arquivos e manter uma segunda cópia da chave sob controle do proprietário. Não enviar chaves por mensagens nem expor credenciais de serviço no cliente. Uma chave perdida impede recuperar os arquivos. Criar a chave apenas uma vez em diretório novo.

```sh
umask 077
export DIVVY_KEY_FILE="$HOME/.divvy-keys/backup-v1.key"
mkdir -p "$HOME/.divvy-keys"
(set -C; openssl rand 32 > "$DIVVY_KEY_FILE")
```

O formato usa AES-256-GCM com nonce aleatório de 12 bytes e tag de 16 bytes. Cada arquivo é autenticado separadamente. Nunca usar conteúdo em recuperação antes da conclusão da verificação. Usar caminhos novos para todas as saídas.

### PostgreSQL

Definir PGHOST, PGPORT, PGUSER, PGDATABASE, PGPASSFILE e PGSSLROOTCERT no ambiente privado. O script exige TLS com verificação do servidor para hosts externos. Utilizar acesso administrativo de backup com permissões adequadas e pg_dump compatível com a versão do servidor. Confirmar a franquia gratuita de tráfego antes de exportar.

```sh
bash scripts/db-backup.sh /volume/privado/public-v1.dvy
bash scripts/db-restore-local.sh /volume/privado/public-v1.dvy divvy_rehearsal_v1
```

O primeiro comando cobre o esquema public, os dados de suas tabelas e o esquema privado de rotinas de recorrência, quando instalado. Não inclui identidades de Auth, credenciais de provedores, arquivos de Storage, papéis globais ou outros esquemas. Não constitui cópia completa do projeto. O segundo comando usa exclusivamente 127.0.0.1, com credenciais locais, e cria um banco novo. Utilizar DIVVY_LOCAL_TEMPLATE para um template local preparado com extensões, papéis e dependências de Auth e Storage compatíveis. A restauração de teste ignora proprietários e ACLs. Uma falha pode deixar um banco vazio, sem substituir bancos existentes. Conferir contagens, chaves, totais e permissões na réplica.

### Storage

Definir DIVVY_STORAGE_URL e DIVVY_STORAGE_KEY apenas no processo administrativo confiável. Conferir o número atual de objetos por leitura de count(*) em storage.objects. Interromper gravações durante a cópia consistente. O utilitário lê cada arquivo em memória, lista pastas e páginas e recusa contagem divergente. Não habilita cobrança nem monitora a franquia do projeto. A ausência de manifest.dvy indica cópia incompleta.

```sh
node scripts/storage-snapshot.mjs /volume/privado/storage-v1 "$EXPECTED_OBJECTS"
node scripts/archive.mjs open /volume/privado/storage-v1/manifest.dvy /volume/privado/inventario.json
```

O manifesto contém bucket, caminho, SHA-256, tamanho e tipo. Descriptografar cada arquivo por identificador para um destino privado novo e comparar o hash antes de qualquer reenvio. A ferramenta não recria buckets, regras de acesso ou usuários, nem reenvia arquivos. Ensaiar isso em ambiente privado e validar a leitura de anexos. Não excluir cópias antigas até concluir o ensaio.

## Leitura dos saldos

A aba Saldos exibe a posição de despesas em BRL antes das liquidações. A data de referência é a data da despesa. Pagamentos ficam em sua própria aba. Um rateio incompleto, uma moeda diferente, um participante ausente ou uma consulta truncada impedem o cálculo. Reconciliar os lançamentos em vez de substituir valores por uma divisão igual. Uma consulta sujeita a RLS pode não enxergar todas as despesas. Validar a visibilidade com contas de teste distintas antes da publicação.

## Grupos e convites

Aplicar em homologação, na ordem, as migrations 20261212160000_atomic_expenses.sql e 20261212163000_membership_bridge.sql. Não executar em lote as migrations históricas sem reconciliar a versão de cada objeto. Não disponibilizar a nova interface antes das funções correspondentes.

A ponte de membros só aceita a configuração inicial com criadores, perfis existentes e nenhum convite ativo. Se houver dados novos, interromper e revisar. Não remover usuários para satisfazer a condição. Ela preenche vínculos ausentes por UUID do criador, conserva owner em divvy_members e admin em divvymembers e mantém a leitura financeira antiga por meio de um espelho. O vínculo atual passa a controlar entrada, saída e visibilidade do grupo. A tabela user_profiles permanece intacta. O cadastro de perfis da aplicação usa userprofiles e preserva registros existentes.

Na homologação, validar a criação de grupo por conta nova e antiga, conferir o perfil e confirmar a presença do criador em ambas as tabelas. Gerar um convite para uma segunda conta de teste com e-mail confirmado. Compartilhar o link manualmente. Não há envio de e-mail. O convite vale sete dias, um novo link substitui o anterior e o aceite atualiza o convite e os vínculos na mesma transação. Verificar que apenas a conta convidada vê o nome do grupo e que a conta perde acesso após sair. Não registrar o link em tickets ou logs.

A alteração restringe chamadas diretas e substitui duas rotinas de criação de vínculo por uma. Conferir integrações externas antes de liberar. Registrar em ambiente privado os grants, rotinas, gatilhos e registros anteriores, com restauração ensaiada. Após ativar a ponte, voltar apenas o frontend antigo pode interromper convites. Em caso de falha, suspender novas escritas e restaurar em conjunto a versão compatível da aplicação e as permissões e rotinas anteriores, preservando os vínculos legítimos criados desde a mudança.

## Despesas recorrentes

A guia Recorrentes permite cadastrar uma regra própria por grupo, selecionar participantes,
pausar/reativar e confirmar a ocorrência vencida mais antiga. A pessoa da sessão é a pagadora;
os centavos remanescentes são distribuídos por ordem estável do UUID. Em frequência mensal ou
anual, o dia inicial continua sendo a referência: dias que não existem são limitados ao último
dia do mês, sem mudar o dia dos ciclos seguintes. Vencimentos usam o calendário de Brasília.

A confirmação é manual e gera uma ocorrência de cada vez. Não há cron, cobrança externa,
propostas de liquidação, importação da tabela legada ou edição retroativa de uma regra. Para
mudar os valores, pause a regra e crie outra. A regra pausa sem apagar lançamentos. Um período
fechado ou participante removido impede o lançamento; a data não avança nessa situação.

A migration `20261214150256_divvy_recurrence.sql` é aditiva e pressupõe que as rotinas de
despesas atômicas e a ponte de membros já estejam instaladas. O bloqueio por regra e a validação
da data esperada impedem duplicidade por cliques concorrentes ou repetição de uma requisição.
O avanço da ocorrência e a gravação dos centavos usam a mesma transação SQL. A função exposta
usa as permissões do usuário; o helper privado só gerencia o vencimento e verifica vínculo,
criador, grupo e estado. Não inclua `divvy_recurrence_private` nos esquemas expostos do Data API.

1. Aplicar a migration **apenas em uma réplica isolada**. Confirmar que a função principal e
   a tabela estão expostas com os grants previstos, sem expor o schema privado. Verificar
   permissões com dois membros do mesmo grupo e com outro grupo.
2. Na aplicação isolada, definir `DIVVY_RECURRING_ENABLED=1`. É uma variável de servidor e
   deve permanecer desativada em previews que usam o mesmo Supabase de produção.
3. Confirmar cadastro, listagem privada, pausa, vencimento, acesso negado, não duplicação,
   rateio, fim de mês e atualização da guia Despesas e dos saldos. Conferir períodos fechados.
4. Somente após homologação e aprovação da revisão, registrar cópia restaurável e aplicar
   a migration antes de habilitar a variável no ambiente correto. Nenhum serviço pago é necessário.
5. Em caso de problema, desabilitar a variável e redeployar; se também for preciso suspender
   chamadas diretas ao banco, revogar a execução de `divvy_run_expense_schedule(uuid,uuid,date)`
   e a escrita na tabela nova após revisão. Preservar regras e despesas já geradas; não apagar
   objetos ou dados para reverter o deploy.

Referências: [RLS do Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)
e [funções do Supabase](https://supabase.com/docs/guides/database/functions).

## Acertos confirmados

A migração `20261214155638_divvy_settlement_payments.sql` requer `divvy_in_group` da
ponte de membros. A tabela nova tem regras por grupo e não modifica o histórico de
despesas. Homologue reportar, confirmar, recusar, cancelar e repetir o mesmo pedido
com contas distintas. Confirme também que outro grupo não vê registros e que não há
alteração financeira antes da confirmação do destinatário.

Com o código publicado e a migração aplicada no ambiente acordado, habilite somente
a variável de servidor `DIVVY_SETTLEMENT_LEDGER_ENABLED=1` nesse ambiente e faça novo
deploy. Para voltar, desligue a variável e publique novamente sem eliminar os
registros. Uma consulta parcial, acerto de ex-integrante ou moeda incompatível
impede a sugestão em vez de omitir parte da dívida. Saldos por datas mostram despesas
sem descontar acertos, e o saldo geral desconta somente os confirmados.

## Retirada do broadcast antigo

Publicar primeiro a revisão aprovada que remove a aba e as rotas de
simulação. Conferir login e acesso protegido nos dois domínios e que as
rotas antigas não respondem com sucesso. Confirmar novamente a contagem
exata, dependências e atividade recente no banco live de homologação.
Apenas quando nenhum consumidor ou dado novo for identificado, executar
[`retire-broadcastmessages.sql`](../supabase/maintenance/retire-broadcastmessages.sql)
com a conexão administrativa correta. Não executar a cadeia de migrações
para fazer esta limpeza. O script usa uma transação, bloqueio com prazo
curto e `DROP TABLE … RESTRICT`; deve abortar se a tabela ganhou dados
ou dependentes, ou se houver espera excessiva. Validar a ausência da
tabela e repetir as verificações sem gravar dados no live.

Se necessário, a reversão da tabela **vazia** é
[`restore-broadcastmessages.sql`](../supabase/maintenance/restore-broadcastmessages.sql),
com `psql -X -v ON_ERROR_STOP=1 -v broadcast_admin_email=ENDEREÇO_CONFIRMADO`
e a conexão do proprietário original. Validar a identidade administrativa
previamente; o script usa a variável como literal SQL e restaura a chave,
a restrição, os grants e as seis políticas anteriores. Se outro objeto de
mesmo nome existir, não sobrescrever. Não há dados a restaurar quando as
pré-condições de retirada são satisfeitas. No site, voltar ao deploy anterior
é independente da recuperação da tabela.
