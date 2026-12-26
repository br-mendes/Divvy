# Divvy — homologação local reconciliada, 25/12/2026

## Escopo

Base publicada verificada: `b5b4e537ac2eba76fed6f81135e0eaa24465faf0`.
Partida: pacote privado aprovado da saída voluntária, árvore
`ff0eabd51ce5532ab65940dfcf64a2d556a39db4`. A candidata antiga da rodada 14
não foi recuperada: foram reconstruídos contratos e regressões sobre
esta base, não o código exato perdido. Os números antigos de cobertura
não são atribuídos a esta composição.

- Saldo e CSV: uma leitura SQL por resposta, escopo de associação atual,
  limites, centavos, intervalos civis inclusivos, histórico após saída e
  reentrada. Completude real depende das políticas de leitura.
- Despesas e grupos: recibos de escrita, listas completas, CAS de edição,
  ETag, conflitos 409/428; a edição permanece sem acesso ativo na UI.
  CAS não foi provado para DELETE nem DML externo direto.
- Arquivamento: escritas financeiras e pausa/recorrência protegidas;
  a regra de congelar projeção depois do arquivamento ainda depende do
  Bruno. Histórico de saída não concede associação ativa.
- Solicitações, autorização e convites: vínculo canônico atual, recibos
  verificáveis, evitar resposta falsa em tentativa ambígua, convites
  atômicos vinculados ao grupo revisado. Sem aprovar remoção de terceiros
  ou exclusão da conta, nem enviar convite real.
- Perfil, métodos e acertos: identidade autenticada, recibos de mutação,
  consulta antes de reenvio, histórico exato, guarda de recurso desabilitado.
  Da interface, testes focais de componentes não equivalem a navegador real.
- Compatibilidade: PostgreSQL 17.12 e Next 16.5.1/Node 24.24 localmente.
  A camada HTTP distingue 200 para leituras válidas de 400, 401, 403, 404,
  409, 428, 501 e 503 para os contratos correspondentes. Não é correto
  forçar respostas 200 para operações inválidas ou não implementadas.

## Ordem de migrations locais

1. `20261225023000_member_departure_history.sql`
2. `20261225024000_balance_snapshot.sql`
3. `20261225024500_expense_csv_snapshot.sql`
4. `20261225025000_guard_archived_financial.sql`
5. `20261225025500_expense_revision.sql`
6. `20261225030000_membership_receipts.sql`
7. `20261225030500_invitation_receipts.sql`

As migrations dependem das predecessoras de finanças, membership, recorrência,
períodos, idempotência e Storage. Não repetir as migrations históricas no
banco hospedado. O fixture nativo em `tests/db/reconciled-finance-fixture.sql`
modela essas dependências com entidades fictícias; não é cópia do schema real.

## Verificações reproduzíveis (isoladas)

- `npm run ci`: estrutura, testes Node, tipos e build.
- `npm run test:db`: cluster PostgreSQL descartável; inclui a sequência
  combinada e concorrência real entre sessões.
- `node scripts/test-http-smoke.mjs`: build local e páginas, autenticação
  anônima e endpoints conhecidos. Repetir com flags habilitadas.
- `node scripts/http-contract-matrix.mjs /caminho/privado/receipt.json`:
  matriz anônima de métodos explícitos em dois perfis; usa provedor fictício
  loopback e exige zero requisições ao provedor. Não é UAT autenticado.
- Cobertura Node: contadores instrumentados de todas as fontes rastreadas
  TS/TSX, inclusive arquivos nunca executados, sem excluir código antigo.
  As evidências desta composição encontram-se no pacote privado, com as
  hashes verificadas. Não comparar percentual Node-only com a cobertura
  antiga combinada de Node + Chromium.

## Bloqueios de publicação

1. Decidir regra de previsão no arquivo (congelada no momento do fechamento
   ou recalculada com roster atual). Conferir histórico e roster separado.
2. Homologar schema real, especialmente ACL/RLS de contas distintas,
   completude das listas, tipo de data e limites PostgREST/Vercel. Revisar
   paths legados, políticas Storage e privilégios antes de aplicar SQL.
3. Homologar login/sessão/MFA, Auth/Storage e Mailjet com ambiente isolado
   autorizado. Acesso a metadados, bytes restaurados e URLs novas/antigas são
   testes distintos; links já emitidos expiram e cópias baixadas não podem ser
   revogadas retroativamente. Nenhum dado ou pagamento real foi utilizado.
4. Rodar navegação autenticada, recuperação de respostas e recarga/remontagem,
   Chrome/Chromium, Firefox e WebKit, teclado, dispositivos e PT-BR. O
   Chromium local foi recuperado de pacote Debian, mas o ambiente impediu
   sua inicialização por restrição de socket; não alegar aceitação visual.
5. Calcular cobertura global da versão integrada, corrigir lacunas
   significativas, sem excluir código só para melhorar o percentual.
6. Revisar backup/restauração com chaves e ACL no ambiente correto. O
   backup de DB não inclui bytes Storage nem identidades Auth. Pausar
   escritas para um ponto de recuperação consistente.
7. Versão/código exato, CI da branch temporária única e aprovação explícita
   de Bruno. Só depois migrations coordenadas, deploy e validação real.
   Não reverter schema destrutivamente nem perder dados para recuperar deploy.

**Situação:** candidata privada local, sem publicação, sem custo adicional.
