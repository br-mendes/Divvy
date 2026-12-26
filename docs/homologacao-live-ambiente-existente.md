# Homologação live do Divvy no ambiente existente

A homologação live histórica usa `integrate/all-prs`, também a branch de
produção. A solicitação de reaproveitar essa infraestrutura não equivale a
uma autorização para publicar um novo SHA, modificar o banco, substituir
dados ou realizar testes financeiros em grupos reais. O guard da Preview
continua ativo. Não criar outro projeto nem recorrer a uma Preview ligada ao
banco produtivo para contornar esse guard.

## Diagnóstico somente leitura de 26/12/2026

- A versão publicada consultada foi `b5b4e537ac2eba76fed6f81135e0eaa24465faf0`,
  Vercel READY. Supabase Divvy `jpgifiumxqzbroejhudc`, PostgreSQL 17.6,
  saudável; `expenses` e `divvyinvites` existentes. Os artefatos novos de
  histórico e saldo ainda não existiam.
- Verificação pública sem sessão: `/auth/login` HTTP 200, `/admin` e
  `/dashboard` HTTP 307 para login, `/api/groups` HTTP 401.
  Isso verifica a resposta da versão em uso, não login autenticado.
- O preflight de metadados da PR, adaptado apenas para o executor SQL
  (transação READ ONLY, fase before e retorno estruturado), encontrou
  quinze pendências: quatorze referentes à mesma relação ausente,
  `public.divvy_requests` (12 colunas, chave única e própria relação);
  uma referente à configuração PostgREST não visível no catálogo.
  Todos os demais critérios da fase before passaram. Nenhum registro
  financeiro, identidade Auth ou objeto Storage foi lido.
- A verificação independente do Data API, usando somente a chave pública e
  um Accept-Profile propositalmente inexistente, retornou 406/PGRST106,
  com indicação dos schemas efetivamente expostos: `public, graphql_public`.
  Não consultou uma relação real. Isso confirma a configuração de runtime
  observada naquela data; o gate SQL continua fail-closed e não foi
  modificado para simular uma configuração de catálogo.

## Correção localizada da relação ausente

Não reaplicar `20260129_000005_groups_extras.sql`: além da tabela de
solicitações, esse arquivo contém funções, tabelas legadas e políticas que
não devem substituir as definições atuais.

Somente depois de aprovação do SHA e da janela de alterações, com backup
restaurável de banco e objetos Storage, e contenção comprovada de todos os
clientes antigos, seguir:

1. Repetir o preflight before e confirmar que a ausência de
   `public.divvy_requests` é a única divergência estrutural. Se o ajuste de
   Data API não estiver visível no catálogo, registrar **separadamente**
   evidência fresca de projeto, instante, HTTP 406, código PGRST106 e a lista
   efetiva de schemas. Exigir `public` e ausência de schemas privados;
   não alterar GUC, configuração ou políticas para simular PASS. Uma falha
   adicional, resposta inconclusiva ou projeto incorreto interrompe a janela.
2. Se a mesma ausência for confirmada, revisar e autorizar especificamente
   `supabase/maintenance/prepare-missing-divvy-requests.sql`. Este arquivo
   cria apenas a tabela ausente, com RLS e grants mínimos, sem registros nem
   políticas permissivas. Se a tabela ou relação legada existir, termina
   com erro em vez de alterar dados. Não o aplicar automaticamente num
   ambiente cuja tabela já exista.
3. Verificar novamente a fase before (a única divergência de catálogo
   aceitável para **revisão humana**, e não PASS automático, é a configuração
   PostgREST com prova independente válida). Aplicar as sete migrations
   candidatas, cada uma revisada e em ordem, com prazos de bloqueio/execução
   limitados e tráfego retido, conforme `docs/rollout-financeiro-candidata.md`.
4. Validar after e somente para a relação preparada no passo 2, autorizar
   `supabase/maintenance/activate-prepared-divvy-requests.sql`, que exige os
   gatilhos e as políticas da candidata antes de habilitar o contrato
   restrito: leitura por administrador atual, inserção de legítimo
   solicitante e rejeição administrativa. Não habilita aprovação direta,
   DELETE ou TRUNCATE. Repetir after e confirmar ACL/políticas.
5. Confirmar o schema efetivo e a versão da aplicação, nunca abrir tráfego
   para a versão antiga sobre um schema incompatível. A versão antiga não
   é rollback funcional seguro após saída com histórico. A liberação só pode
   ocorrer após aprovações e recuperação própria, sem restaurar por cima de
   dados mais novos.

Os arquivos de manutenção são opcionais, específicos do diagnóstico,
deliberadamente separados das sete migrations. Não constituem autorização
de execução nem serão executados por um deploy comum.

## Prova da correção

`bash tests/db/requests-bootstrap.sh` sobe e remove um banco descartável em
loopback. Reproduz a relação ausente, verifica falha inicial, prepara a
tabela sem permissões de escrita efetiva, valida before, aplica as sete
migrations, valida after, confirma que ainda não há inserção de negócio
antes da ativação, ativa políticas e testa recibo próprio, duplicidade,
identidade forjada, alvo externo, auto-solicitação, aprovação indevida,
isolamento entre membros, rejeição do administrador, proibição de DELETE
e TRUNCATE e reemissão de pedido. Também exige falha de reexecução dos dois
arquivos de manutenção. A suíte não usa dados reais ou credenciais de
produção e não representa homologação live autenticada.

## Próximo marco

Uma PR com CI verde e o pré-requisito preparado localmente é candidata para
revisão, não liberação live. O backup/restauração coerente de banco e Storage
(hospedado), contenção de tráfego antigo, aprovação explícita do SHA e
janela coordenada continuam indispensáveis. O usuário deve receber o link
para teste live quando a versão estiver efetivamente apta, sem criar outro
projeto ou reabrir o deploy automático.
