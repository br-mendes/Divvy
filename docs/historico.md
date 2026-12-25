# Divvy — Histórico de decisões e implementações

**Última revisão em 18/12/2026.** O site de homologação em modo live usa `integrate/all-prs`. O [PR #138](https://github.com/br-mendes/Divvy/pull/138) foi publicado após aprovação de Bruno, no commit [2d6d63b](https://github.com/br-mendes/Divvy/commit/2d6d63bd7410980ed7678ddd0de6d16ea5f18a96), com as três migrações aplicadas sem excluir dados. As decisões de 12/12 abaixo descrevem aquele momento e não representam pendências atuais.

Use este arquivo como registro permanente. Atualize-o na mesma branch de cada mudança. Preserve os fatos anteriores ao registrar revisões, reversões ou substituições. Para a próxima atualização, consulte o [fluxo de trabalho](fluxo-de-atualizacao.md) e o [manual de recuperação](operacao-financeira.md).

## 18/12/2026 — Contrato HTTP administrativo (01.1)

Base a972c12. A suíte local de duas especificações passou em 57 testes com Supabase simulado. As quatro rotas suspensas devem devolver 501 nos cinco métodos. Estatísticas exige autenticação no GET (401 anônimo) e rejeita os quatro demais métodos com 405. O teste HTTP usa o Next local do CI. A cobertura medida nos cinco módulos não se estende ao aplicativo inteiro.

Sem mudança de comportamento em produção, banco ou plano. Se houver incompatibilidade, revisar a expectativa contra o contrato antes de integrar. Para desfazer, reverter apenas os testes e este registro.

## 18/12/2026 — Arquivamento dos fluxos manuais de integração

Na branch do PR #164, integrate-open-prs-no-gh.yml e integrate-open-prs.yml receberam o sufixo .disabled. O primeiro falhava na leitura do YAML na linha 67. Ambos previam reunir PRs em bloco e forçar o envio para integrate/all-prs por padrão. O conteúdo ficou preservado para consulta. Os fluxos Divvy checks e GitHub Pages permanecem inalterados.

A integração segue por revisão individual e aprovação do SHA. Nenhuma migração ou cobrança. Para recuperar o conteúdo, consultar os arquivos arquivados. Antes de reativar qualquer automação, revisar o destino, eliminar o envio forçado e interromper em conflitos.

## 18/12/2026 — Consultas do painel administrativo

O PR #164 foi publicado em c9d972e nos dois domínios. Nesta revisão, somente a consulta mais recente pode atualizar as listas de chamados, usuários e grupos. A mensagem de lista vazia cobre todos os chamados e a seção ativa é anunciada.

Com requisições simuladas concluídas em ordem inversa, a base sobrescreveu chamados recentes e a correção preservou a resposta mais recente nas quatro seções. Passaram 58 testes locais em duas especificações. Ainda falta validar visualmente com sessão administrativa. Sem migração ou custo adicional. Reversão por revert desta mudança de interface e dos testes associados.

## Ambientes e responsabilidades

| Serviço | Uso no Divvy |
|---|---|
| [Site](https://divvyapp.online) | Domínio de produção. DNS administrado na Cloudflare. |
| [GitHub](https://github.com/br-mendes/Divvy) | Código, testes, migrations e esta documentação. A branch padrão do GitHub ainda é `main`. |
| [Vercel](https://vercel.com/brunos-projects-149e8d0e/divvy) | Projeto `divvy`. A branch de produção é `integrate/all-prs`. Confirmar o vínculo antes de cada publicação. |
| Supabase | Projeto Divvy. Banco PostgreSQL, sessão, OAuth e Storage. |
| GitHub Actions | O workflow [Divvy checks](../.github/workflows/divvy-checks.yml) usa configuração fictícia e PostgreSQL local descartável. |

Bruno aprova cada publicação. Quem implementa a mudança deve apresentar as evidências, registrar a decisão e acompanhar o deploy. Usar apenas recursos gratuitos. Se uma operação exigir pagamento ou ultrapassar a franquia, interromper essa operação e informar o custo antes de prosseguir.

## 15/12/2026 — Criação, atalhos e categorias

O PR #160 foi publicado nos dois domínios e sua branch temporária foi
removida. A [rodada seguinte](criacao-atalhos-categorias.md) unifica a
criação de grupos, distingue grupos nos atalhos de despesas e saldos
e torna mais segura a organização das categorias. Sem migrações.

## 15/12/2026 — Página de grupos unificada

O PR #159 foi publicado nos dois domínios e sua branch temporária foi
removida. A [rodada seguinte](grupos-unificados.md) mantém a lista e o
resumo financeiro em uma só página, preserva links antigos e melhora
comprovantes, convites e membros. Sem alterações no banco.

## 15/12/2026 — Painel, acertos e conclusão de grupos: 15 ajustes

O PR #158 foi publicado nos dois domínios e a branch temporária foi
removida. A [rodada seguinte](painel-acertos-conclusao.md) facilita achar
grupos ativos, consultar quem deve confirmar cada pagamento e revisar os
impedimentos antes de concluir um grupo. Nenhuma alteração no banco.

## 15/12/2026 — Despesas, recorrências e períodos: 15 ajustes

O PR #157 foi publicado nos dois domínios e a branch temporária foi
removida. A [rodada seguinte](despesas-recorrencias-periodos.md) facilita a
consulta de despesas e rateios, separa vencimentos de recorrências e torna
mais clara a revisão de períodos. Sem alterações no banco ou permissões.

## 15/12/2026 — Rodada de 50 ajustes

O PR #156 foi publicado nos dois domínios e a branch temporária foi
removida. A [rodada de 50 ajustes](rodada-50-ajustes.md) registra as
mudanças de comportamento por área e o plano de validação e reversão.

## 15/12/2026 — Despesas, recorrências e pedidos

O PR #155 foi publicado nos dois domínios, sem mudanças no banco. A
branch temporária foi removida. A [rodada seguinte](despesas-recorrencias-pedidos.md)
registra melhorias de fluxo e as condições para ativar a edição de
despesas sem sobrescrever alterações simultâneas.

## 15/12/2026 — Grupo fixo, categorias e períodos

O PR #154 foi publicado nos dois domínios e a branch temporária foi
removida. A [rodada seguinte](configuracao-categorias-periodos.md)
distingue gravações confirmadas de resultados incertos e só libera ações
sobre categorias ou períodos com as leituras necessárias verificadas.

## 15/12/2026 — Escolha de grupo, membros e previsão

O PR #153 foi publicado nos dois domínios e sua branch temporária foi
removida. A [rodada seguinte](escolha-grupo-membros-previsao.md) ajuda a
identificar o grupo certo, evita repetir remoções não confirmadas e
diferencia o subtotal mensal do total previsto depois do arquivamento.

## 15/12/2026 — Lista de grupos, pagamentos e perfil

O PR #152 foi publicado nos dois domínios e sua branch temporária foi
removida. O [lote seguinte](grupos-pagamentos-perfil.md) melhora a navegação
da lista, esclarece filtros e estados do histórico, e evita descartar
silenciosamente edições no perfil. Sem mudanças no banco ou permissões.

## 15/12/2026 — Períodos, saldos e comprovantes

O PR #151 foi publicado nos dois domínios sem mudança no banco e sua branch
temporária foi removida. A [rodada seguinte](periodos-saldos-comprovantes.md)
corrige períodos de links compartilhados, facilita a atualização dos saldos
e melhora a conferência de comprovantes. Sem mudança de dados ou permissões.

## 15/12/2026 — Conclusão, rateios e convites

O PR #150 foi publicado nos dois domínios e a branch temporária foi
removida. O [lote seguinte](conclusao-rateios-convites.md) confirma o
estado após uma tentativa incerta de encerramento, facilita a conferência
dos rateios e melhora o uso do modal de convites com teclado. Sem mudanças
no banco, custos ou permissões.

## 15/12/2026 — Painel inicial, recorrências e categorias

O PR #149 foi publicado nos dois domínios, sem mudanças no banco, e
a branch temporária foi removida. O [lote seguinte](resumo-recorrencias-categorias.md)
esclarece valores previstos, facilita a consulta de recorrências e organiza
a edição de categorias, sem alterar valores ou permissões.

## 15/12/2026 — Consulta de despesas, membros e pagamentos

O PR #148 foi publicado nos dois domínios e sua branch temporária foi
removida. O [lote seguinte](despesas-membros-pagamentos.md) melhora listas,
filtros e a revisão de acertos, sem alteração no banco ou nos acessos.

## 15/12/2026 — Revisão de períodos, comprovantes e perfil

O PR #147 foi publicado nos dois domínios com as três migrações aplicadas
e os métodos do perfil e comprovantes ativados. A branch temporária foi
removida. O [lote seguinte](revisao-periodos-comprovantes-perfil.md)
melhora a conferência de períodos, a consulta de comprovantes e o formulário de
métodos de pagamento, sem mudar o banco nem permissões.

## 15/12/2026 — Fluxos financeiros e controles internos

O PR #146 foi publicado nos dois domínios. Seu sucessor prepara
[fechamento transacional de períodos, proteção contra despesas duplicadas,
métodos de pagamento e comprovantes](periodos-despesas-perfil-comprovantes.md).
O teste multiusuário usa contas e valores fictícios. Métodos novos começam privados. O depósito novo separa os comprovantes
das permissões do depósito antigo. As ativações ficam sujeitas à próxima
publicação aprovada.

## 15/12/2026 — Segundo bloco no PR #146

O [segundo bloco](segundo-bloco-pr146.md) acrescenta 15 melhorias em convites,
períodos, rateios, saldos e perfil ao primeiro lote, na mesma branch e no
mesmo PR. Sem migração, mudança de permissões ou custo adicional.

## 15/12/2026 — Organização de grupos e acertos

O PR #145 foi publicado nos dois domínios sem mudança no banco e a
branch provisória foi removida. O [mega bloco seguinte](mega-bloco-15-organizacao-acertos.md)
abrange lista de grupos, categorias, recorrências, pedidos e acertos.

## 15/12/2026 — Rateios, exportação e acertos

O PR #144 foi publicado nos dois domínios, sem migração, e a branch
temporária foi removida. O [próximo bloco](bloco-rateios-exportacao-acertos.md)
melhora a leitura dos rateios, permite datas independentes para o CSV e
facilita a consulta do histórico de pagamentos.

## 15/12/2026 — Cadastro e navegação

O PR #143 foi publicado nos dois domínios e a branch temporária foi
removida. O [bloco de cadastro](bloco-cadastro-e-navegacao.md) melhora
a revisão de grupos, o formulário de despesas e o histórico entre seções,
sem alterar o banco.

## 15/12/2026 — Comprovantes, solicitações e painel

O PR #142 foi publicado nos dois domínios, sem alterações no DNS ou no
banco; a branch temporária foi removida. O [bloco seguinte](bloco-anexos-solicitacoes-painel.md)
habilita a consulta de comprovantes existentes e melhora as solicitações
e a navegação no painel sem alterar permissões.

## 15/12/2026 — Mega bloco de acesso e conta

O PR #141 foi publicado nos dois domínios sem migração e a branch
temporária foi removida. A [próxima rodada](mega-bloco-15-acesso-conta.md)
organiza quinze mudanças de acesso e documenta as opções de marca do
Google sem prometer ocultação do endereço ou trocar o provedor.

## 15/12/2026 — Mega bloco de uso diário

O PR #140 foi publicado nos dois domínios sem migração, e a branch
temporária foi removida. O [próximo lote](mega-bloco-15-uso-diario.md)
reúne quinze melhorias em despesas, membros, convites, categorias e períodos.

## 15/12/2026 — Mega bloco da jornada de grupos e acertos

O PR #139 foi publicado nos dois domínios com a migração de confirmação
por recebedor. A branch integrada foi removida. O [novo mega bloco](mega-bloco-15-grupos-pagamentos-fechamento.md)
melhora a revisão e a recuperação em grupos, pagamentos, saldos,
recorrências e fechamento, sem mudança no banco.

## 15/12/2026 — Confirmação por recebedor no fechamento total

O PR #138 foi verificado nos dois domínios. A próxima [regra de fechamento total](fechamento-total-confirmacoes.md)
mantém o grupo aberto enquanto houver acertos pendentes ou saldo diferente de zero por pessoa,
sem substituir a conferência de rateios já instalada.

## 15/12/2026 — Isolamento, fechamento e resumo financeiro

O PR #137 foi verificado nos dois domínios e sua branch foi removida.
O próximo [lote financeiro](grupos-fechamento-projecoes.md) prepara melhorias de isolamento,
regras de recorrência, confirmação de fechamento, pagamentos parciais e o resumo mensal.
As migrations foram ensaiadas em ambiente descartável, sem tocar o banco live.

## 15/12/2026 — Mega bloco de categorias, CSV e atendimento

O PR #136 foi confirmado nos dois domínios e sua branch foi removida.
A [rodada seguinte](mega-bloco-15-categorias-exportacao-ajuda.md) traz quinze
mudanças de produto sem migrations, serviços pagos ou alterações de permissões.

## 15/12/2026 — Mega bloco com quinze melhorias

O PR #135 foi verificado nos dois domínios e sua branch temporária foi removida.
O [mega bloco seguinte](mega-bloco-15-despesas-saldos-grupos.md) reúne quinze mudanças
de produto em cinco frentes. Os testes usam dados fictícios e a publicação
continua condicionada à aprovação do commit testado.

## 15/12/2026 — Filtros, convite e tela de nova senha

O PR #134 foi verificado nos dois domínios e sua branch temporária foi removida.
A [rodada seguinte](rodada-filtros-convite-nova-senha.md) prepara cinco melhorias,
sem alteração no banco, permissões, serviços de e-mail ou custos.

## 15/12/2026 — Painel, consulta e participantes

O [PR #133](https://github.com/br-mendes/Divvy/pull/133) foi aprovado e publicado na homologação live no commit [6dbd330](https://github.com/br-mendes/Divvy/commit/6dbd33044a24c636f37e0a7e6fb1b2761d6136bd), sem mudanças no banco. O bloco seguinte cobre [painel, histórico de períodos, grupos arquivados, visibilidade da senha e seleção de participantes](rodada-painel-periodos-e-participantes.md).

## 15/12/2026 — Navegação e conferência

A próxima rodada cobre [navegação móvel, cadastro, rateios, recorrências e cópia de sugestões](rodada-recorrencias-rateio-cadastro.md). Ela usa uma única branch temporária e só é publicada após aprovação do SHA testado. A base não precisa de migração e não há novo recurso pago.

## 12/12/2026 — Recuperação de produção

| Incidente ou decisão | Implementação e resultado |
|---|---|
| Projeto pausado | Reativação no plano gratuito. O painel voltou a indicar funcionamento normal. Não houve migração de dados nessa etapa. |
| Retorno do login | URL padrão atualizada para `https://divvyapp.online`. O callback `/auth/callback` já estava permitido. Os provedores Google e e-mail estavam habilitados. |
| Sessão perdida após o Google | [1607f61](https://github.com/br-mendes/Divvy/commit/1607f61) e [e537fb7](https://github.com/br-mendes/Divvy/commit/e537fb7) alinharam middleware e rota de sessão ao cliente SSR do Supabase e preservaram cookies no redirecionamento. |
| Painel de grupos | [7993b2d](https://github.com/br-mendes/Divvy/commit/7993b2d) corrigiu a leitura dos campos `divvy_id` e `user_id` da tabela `divvy_members`. |
| Validação | O login Google chegou ao painel, a sessão sobreviveu ao recarregamento e um grupo real abriu. O login por senha ainda não teve validação completa. |
| Acesso às tabelas financeiras | Com aprovação de Bruno, ativamos RLS em `recurring_expenses`, `settlement_proposals`, `settlement_transactions` e `user_balances`. Sem políticas de liberação, os clientes comuns ficam bloqueados nessas quatro tabelas. Conferimos RLS ativo nas 25 tabelas públicas visíveis. A [migration de registro](../supabase/migrations/20261212151000_financial_rls.sql) está no PR. |

A ativação de RLS não prova que todas as políticas isolam os grupos corretamente. A revisão dos indicadores do Supabase encontrou nove categorias de alerta e nenhuma crítica naquele momento. Revisar permissões de funções, acesso via GraphQL, políticas sobrepostas, índices e opções de autenticação disponíveis sem custo.

## 12/12/2026 — Reestruturação em revisão

Os itens abaixo aguardam homologação e aprovação. O código em `refactor/divvy-2` ainda não substituiu o aplicativo público.

| Área | O que mudou | Evidência |
|---|---|---|
| Inventário | A base tinha 262 arquivos, 62 rotas de API, 30 páginas e 16 arquivos SQL. A leitura automática foi integral. A análise manual se concentrou nos fluxos prioritários. | Base `7993b2d` |
| Sessão e manutenção | Destinos internos de login centralizados, respostas de sessão reduzidas, remoção de rotas e telas de diagnóstico, dependência antiga de autenticação retirada e testes de regressão adicionados. | [Primeiro conjunto validado](https://github.com/br-mendes/Divvy/commit/15b3167) |
| Despesas e rateios | O formulário e as rotas por grupo passaram a calcular em centavos, distribuir sobras e recusar totais incorretos. A função `divvy_save_expense` grava despesa e parcelas na mesma transação. A edição exige a divisão completa. | [37f6622](https://github.com/br-mendes/Divvy/commit/37f6622) |
| Interface | As telas de saldos, despesas e criação de despesa substituíram exemplos e salvamento simulado pela seleção de grupos reais. | [37f6622](https://github.com/br-mendes/Divvy/commit/37f6622) |
| Saldos | Uso da data da despesa, do pagador e das parcelas reais. Não estimar uma divisão igual quando faltarem dados. O saldo apresentado considera despesas em BRL antes das liquidações. | [db3d7be](https://github.com/br-mendes/Divvy/commit/db3d7be) |
| Recuperação | Scripts de cópia criptografada do esquema público e de objetos do Storage. Ensaio de restauração com dados sintéticos, rejeição de arquivo adulterado e proteção contra sobrescrita. | [Manual](operacao-financeira.md) |
| Membros e perfis | `divvy_members` é a origem das novas gravações. A ponte mantém `divvymembers` compatível com leitores antigos. O papel de criador é `owner` na atual e `admin` na antiga. Cadastros usam `userprofiles` por UUID, preservando registros existentes. | [3441fac](https://github.com/br-mendes/Divvy/commit/3441fac) |
| Convites | Link para compartilhamento manual, válido por sete dias e vinculado à conta convidada com e-mail confirmado. Reemissão substitui o link anterior. O aceite ocorre na mesma transação da entrada no grupo. Não há disparo automático de e-mail. | [3441fac](https://github.com/br-mendes/Divvy/commit/3441fac) |

### Diagnóstico que orientou as decisões

- Todos os grupos tinham criadores identificados. Os vínculos sem correspondência entre as duas tabelas eram de criadores. A diferença de papel corresponde à convenção de cada tabela.
- Os perfis estavam em `userprofiles`. Não unir registros por e-mail nem remover `user_profiles` antes de mapear as dependências.
- Os rateios conferiam com os totais em BRL. Os convites pendentes estavam vencidos. Refazer as verificações e o inventário do Storage antes de exportar.
- O conector não apresentou migrations registradas na base. Os SQLs do repositório não bastam para reconstruir o ambiente real sem conferir esquema, funções, triggers, políticas, papéis e extensões.
- A política de leitura de membros mostrava apenas o vínculo da conta conectada. A migration proposta permite consultar a lista do próprio grupo, mantém a compatibilidade com os leitores financeiros e interrompe a operação se o cenário de membros ou convites tiver mudado.

### Testes já executados

O [GitHub Actions do commit 3441fac](https://github.com/br-mendes/Divvy/actions/runs/49015094903) aprovou os 11 testes automatizados, a checagem de tipos, a compilação e o ensaio PostgreSQL. Em ambiente descartável, foram verificados o bloqueio de grupos distintos, os convites, a saída do membro, o impedimento de saída do criador, as datas fechadas, a reversão após falha de inserção e a recusa de migração com participante não revisado. O teste de Storage usou objetos simulados. O resultado vale para aquela revisão. Verificar a execução do último commit antes de aprovar.

## Plano de 12/12/2026 (registro histórico)

1. **Recuperação real.** Fazer backup criptografado em destino privado e confirmar a franquia gratuita. Incluir dados e esquema, dependências de Auth, Storage, permissões, funções e configurações. Restaurar em ambiente isolado e comparar contagens, hashes, vínculos e totais. Não há cópia real restaurada e aprovada até esta revisão.
2. **Banco de homologação.** Atualizar a comparação com [reconcile_members.sql](../supabase/reconcile_members.sql). Conferir o registro de RLS. Ensaiar primeiro a migration financeira `20261212160000` e depois a ponte de membros `20261212163000`. Parar diante de divergências. Não executar em lote os SQLs históricos.
3. **Acesso e finanças.** Validar com contas de teste de grupos diferentes, proprietário, participante, convidado, ex-membro e visitante. Cobrir senha, Google, sessão, recuperação de acesso, convites, anexos, exportação, pagamentos, estornos, envios repetidos e edições simultâneas. Conferir acesso aos dados antes e depois de sair.
4. **Homologação da aplicação.** Confirmar ambiente de prévia isolado e gratuito. A tentativa anterior não publicou uma prévia. Não usar destino ambíguo. Conferir celular, acessibilidade, estados de erro e páginas com dados reais de teste.
5. **Retorno e decisão.** Atualizar o PR 95, informar os resultados, riscos e reversão e aguardar a aprovação de Bruno para o commit identificado. Até a aprovação, manter o rascunho e não alterar a produção.
6. **Publicação coordenada.** Com a aprovação, aplicar somente as mudanças de banco validadas, confirmar compatibilidade e integrar o PR em `integrate/all-prs`. Verificar o deploy da Vercel, testar o domínio oficial, registrar a versão e encerrar a branch temporária.
7. **Limpeza e manutenção.** Seguir o [inventário de branches](inventario-branches-2026-12-12.md). Consolidar documentação antiga, revisar os workflows de integração em massa e do GitHub Pages e remover o que tiver sido substituído. Prosseguir com tipos do banco, desempenho, regras administrativas, privacidade e monitoramento gratuito.

## 12/12/2026 — Política de versões

Bruno definiu uma branch temporária por atualização, testes antes do retorno e aprovação explícita antes da integração. A próxima atualização começa a partir da produção validada. A anterior deve ser excluída assim que o trabalho estiver preservado e publicado. As decisões ficam neste arquivo e nos PRs, mesmo após a exclusão das branches. O [procedimento](fluxo-de-atualizacao.md) registra também o tratamento de alterações canceladas e da limpeza inicial. Essa decisão de processo não aprova o PR 95.

## Modelo para a próxima entrada

Copiar o bloco para uma nova seção datada. Preencher o que já for conhecido no PR. Acrescentar a confirmação da publicação como comentário no PR e consolidá-la neste arquivo na atualização seguinte, sem abrir um commit direto em produção.

- Data, responsável, branch, PR e SHA avaliado
- Problema, decisão e motivo
- Arquivos, banco e integrações afetados
- Testes, evidências, limitações e possíveis custos
- Backup e procedimento de reversão
- Decisão de Bruno, data e referência da aprovação
- SHA publicado, deploy, validações no domínio e incidentes
- Branch removida, pendências e próxima prioridade

## 13/12/2026 — Revisão das dependências

Removidos `axios`, `html2pdf.js`, `uuid` e `@types/uuid`, sem referências no código. O lockfile foi atualizado sem alterar a implementação dos fluxos. A revisão de dependências ainda não encerra os alertas do Next.js. A homologação continua bloqueada até separar a prévia do banco de produção.

## 14/12/2026 — Primeiro lote de limpeza do esquema

`broadcastmessages` é a primeira candidata: a leitura contou zero linhas, nenhuma
dependência de funções, views, chaves estrangeiras de outras tabelas, triggers
não internos ou publicações, e nenhuma referência no repositório. Existem
políticas de acesso: isso não comprova que integrações externas abandonaram a
tabela. `user_profiles` e `divvymembers` continuam em uso; não remover. Nenhuma
coluna foi classificada para descarte neste lote.

O [script manual](../supabase/maintenance/retire-broadcastmessages.sql) fica fora
das migrações automáticas. Antes de executá-lo em produção, validar consumidores
externos, salvar e ensaiar a restauração do DDL da tabela, com grants e políticas,
e aprovar a revisão testada. O script aborta diante de dados, dependências
detectadas ou espera excessiva; não usa `CASCADE`. A suíte descartável cobre
tabela preenchida, dependência por view/função, remoção vazia e reexecução.

## 14/12/2026 — Preparação das funções de produção

A conferência somente leitura confirmou que as quatro RPCs novas ainda não
existem e que as rotinas legadas continuam acessíveis à versão atual. O gerador
`node scripts/prepare-rpc-rollout.mjs` escreve SQL para uma pré-instalação
transacional: usa as definições já versionadas, recusa sobrescrever, não altera
dados, tabelas, triggers ou permissões de rotinas antigas. As novas funções
ficam sem acesso de clientes. Isso **não** habilita o PR: ainda são necessárias
as migrações completas, a validação de rateios com outros integrantes, a
verificação da ponte de convites e o backup restaurável do banco e Storage.
Não execute a saída em produção sem esses requisitos e sem a janela de mudança.

## 14/12/2026 — Atualização de segurança do framework

O PR 95 foi integrado. A Vercel serve a revisão aprovada `f0a528a`; o merge
`28e0abf` tem a mesma árvore de código. As quatro funções de despesas e
convites foram ativadas. A página de login e o bloqueio de acesso anônimo à
API foram verificados no domínio; os fluxos com contas reais não foram
testados. Nenhuma tabela ou coluna foi removida.

Este novo ciclo atualiza Next.js e React, adapta cookies e parâmetros
assíncronos e cobre login, sessão, redirecionamentos e acesso anônimo na
compilação local. Não altera o Supabase, os contratos das RPCs, os dados nem o
domínio. Não exige serviços pagos. Para reverter após a publicação, restaurar
o deploy anterior compatível na Vercel e reverter o PR em um novo commit,
sem reverter as migrações anteriores.

O atalho `next lint` não existe no Next.js 16 e foi retirado (o CI já usava
a checagem de tipos). O typecheck gera os tipos de rotas antes do TypeScript.
Foram atualizadas também dependências indiretas vulneráveis no lockfile:
`cross-spawn`, `protobufjs`, `lodash` e `ws`.

A URL pública do Supabase embutida no site atual corresponde ao projeto
que recebeu as migrations anteriores. A Vercel configura a mesma URL para
produção e prévia. Por isso os testes desta entrega usam configuração
descartável local, sem ler ou gravar dados do projeto hospedado.

Auditoria de dependências de produção com `npm audit --omit=dev`:
19 alertas (3 críticos) no código publicado; 10 alertas (nenhum crítico)
no novo lockfile. Os alertas restantes seguem abertos, principalmente na
cadeia de dependências do envio de e-mail. A atualização do Resend é
separada para validar entrega sem disparar e-mails reais nesta rodada.

## 14/12/2026 — Despesas recorrentes em revisão

- Ponto de partida: produção em `7e9773a` (#96). Os experimentos antigos de recorrência e
  liquidação continuam preservados em `main`; não mesclar #55 ou #93 em bloco.
- A proposta reaproveita a ideia de recorrência, não a rota antiga. Mantém regras de uso
  individual por grupo, participantes fixos, valor em centavos e lançamento manual sem duplicidade.
- O registro novo usa o modelo atual de despesas e não altera a tabela legada. Esta revisão
  permanece desabilitada até homologação em ambiente isolado e aprovação de publicação.
- Liquidações permanecem fora desta entrega. A sequência de migração, validação e reversão está no
  [manual de operação](operacao-financeira.md#despesas-recorrentes).

## 14/12/2026 — Sugestão de liquidação em revisão

- A primeira proposta opera em Saldos, a partir dos saldos de despesas em BRL e do período selecionado. Calcula quem pagaria a quem, em centavos, sem gravar nem enviar pagamentos.
- O saldo continua sendo anterior aos pagamentos e a interface avisa disso, inclusive no texto copiado. Não promete o menor número de transferências possível.
- A API usa a mesma sessão, autorização de grupo e checagem de rateios do saldo. Não usa uma chave administrativa, não reabre as tabelas legadas e não precisa de migração.
- Aceite, confirmação ou registro de pagamentos não fazem parte desta alteração. Os experimentos em `main` permanecem preservados.

## 14/12/2026 — Acertos confirmados em revisão

- Em Pagamentos, quem transferiu dinheiro fora do Divvy informa valor, data e destinatário. Somente quem recebeu confirma ou recusa; quem informou pode cancelar enquanto pendente. O Divvy não movimenta dinheiro.
- No saldo geral, sem filtro de período, somente acertos confirmados reduzem a dívida de quem pagou e o crédito de quem recebeu. Filtros por data continuam calculando somente as despesas do período, sem atribuir acertos antigos ao recorte errado.
- Registro aditivo em `divvy_settlement_payments`, separado das tabelas antigas. A tentativa repetida não duplica o lançamento e as decisões ficam registradas. Não há alteração em despesas existente nem importação do legado.
- Ativação condicionada à migração testada e à publicação do SHA aprovado. `DIVVY_SETTLEMENT_LEDGER_ENABLED` fica desligada por padrão. A reversão é desabilitar a variável e preservar os registros.

## 14/12/2026 — Exportação de despesas e próximos lotes

- O PR #99 entrou no ar no merge `790cf7a`; a migração `20261214172124`
  instalou o registro de acertos. Login e acesso anônimo às rotas financeiras
  foram conferidos nos dois domínios, sem lançar pagamentos no ambiente live.
- O botão Exportar CSV antes chamava uma rota provisória que não produzia
  arquivo. O novo download usa a sessão do membro e os filtros do período,
  mantém valores na moeda registrada e não inclui e-mails nem rateios.
  Arquivos acima de 5.000 linhas de dados ou 4 MiB pedem um recorte menor.
- Este lote não muda banco, dependências, franquias nem os cálculos. Para
  reverter, usar o deploy anterior ou reverter o PR sem alterar dados.

### Lotes seguintes preparados

1. **Histórico de acertos.** Hoje o painel mostra só os 100 registros recentes.
   Paginar por data de registro e ID, filtrar por situação e destacar as
   confirmações que aguardam a pessoa conectada, mesmo se forem antigas.
   Validar que consultar ou filtrar a lista não altera saldos nem as regras
   de confirmação; testar dois grupos, registros simultâneos e lista vazia.
2. **Segurança da cadeia de e-mail.** Medir os avisos no lockfile em uso,
   separar as correções do Resend das demais e ensaiar os envios com um
   transporte simulado. Validar destinatário, retorno de erro e ausência de
   envios reais. Não mudar senhas, provedores, planos ou regras de autenticação.

## 14/12/2026 — Histórico de acertos por página

- O PR 100 publicou o CSV no merge `94bb2ff`, sem migração. Os dois
  domínios entregaram login e bloquearam a exportação anônima.
- A lista de acertos passa a buscar 25 registros por página. O filtro
  “Aguardando minha confirmação” consulta todas as pendências do usuário
  atual no grupo, inclusive as que não aparecem na primeira página geral.
- A ordenação por registro e ID reaproveita os índices existentes
  (`divvy_settlement_history_idx` e `divvy_settlement_status_idx`). Não muda
  o banco, valores, saldos, autorização, decisões ou a ativação do recurso.
  Para reverter, restaurar a versão anterior do aplicativo sem tocar no banco.

## 14/12/2026 — Atualização do envio de e-mails

- O histórico de acertos do PR #101 foi publicado no merge `ae6b1ee` e
  conferido nos dois domínios, sem migração.
- O SDK Resend passa de 3.5.0 para 6.44.0. A rotina interna de solicitação
  exige confirmação de aceite do provedor, não confunde a resposta com
  entrega e não expõe detalhes privados em erros. Destinatários recebem
  mensagens individuais; o transporte é simulado nos testes.
- A rota pública antiga devolvia sucesso sem enviar e a tela de testes
  não era usada pelos fluxos do app. Ambas foram retiradas. O cadastro do
  Supabase permanece inalterado, sem novas notificações no site.
- Auditoria de produção: 10 → 6 alertas (3 moderados, 3 altos, nenhum
  crítico). Os seis restantes ficam para revisão separada. Sem mudança de
  banco, plano ou configuração; para reverter, restaurar o deploy anterior.

## 14/12/2026 — Revisão das dependências restantes

- O PR #102 foi publicado no merge `fe90bbed`; a tela e a rota antiga de
  teste responderam 404 nos dois domínios, sem alteração no cadastro.
- Removido o SDK `@google/genai`, que não era referenciado pelo aplicativo.
  A remoção retira a cadeia não usada de `gaxios`, `rimraf`, `glob`,
  `minimatch` e `brace-expansion` das dependências de execução.
- Atualizado `source-map-js` dentro da faixa compatível do PostCSS.
  A alteração não muda funcionalidades, banco, variáveis da hospedagem
  ou custos. Para reverter, restaurar o deploy anterior.
- `npm audit --omit=dev`: seis alertas antes e zero depois nesta rodada.
  A auditoria completa ainda registra 13 alertas em dependências de
  desenvolvimento; a modernização dessas ferramentas fica separada.

## 14/12/2026 — Auditoria das ferramentas de desenvolvimento

- O PR #103 foi publicado no merge `1336b975`; os dois domínios
  passaram nas checagens pós-publicação, sem migração.
- Retirado o ESLint 8 sem configuração ou execução no CI; a checagem de
  tipos, testes e build continua. Atualizados PostCSS, Autoprefixer,
  Tailwind e dependências indiretas sem trocar suas versões principais.
- A checagem HTTP também confirma que o CSS compilado carrega e preserva
  utilitários do Tailwind. Auditoria completa: de 13 para zero alertas
  reportados pelo npm nesta rodada; auditoria de execução segue em zero.
- Sem mudança no banco, custos ou configuração hospedada. Reversão
  pelo deploy anterior ou por reversão do PR.

## 14/12/2026 — Retirada do broadcast antigo

- O PR #104 foi publicado no merge `e478d48`; login, cadastro e CSS
  carregaram nos dois domínios.
- As três rotas de broadcast eram simulações: não liam, agendavam nem
  excluíam mensagens. Retirada a aba administrativa que as consumia.
  Usuários, grupos, chamados e notificações não foram alterados.
- A tabela `public.broadcastmessages` tinha zero linhas e nenhuma view,
  referência externa por chave estrangeira, rotina consumidora, trigger
  de aplicação ou publicação. Não houve requisição REST identificada na
  janela consultada. Logs não provam que nenhum cliente externo exista.
- Remoção exclusiva dessa tabela, somente após aprovação, com nova
  checagem no banco real e execução manual do script já testado.
  Nenhuma outra tabela ou coluna integra este lote.

## 14/12/2026 — Inventário do banco legado

- PR #105 publicado no merge `7f01f883`; a tabela vazia de avisos
  foi removida e o fluxo financeiro foi preservado.
- O [inventário do banco legado](inventario-banco-legado.md) separa
  candidatas de objetos ainda consumidos. Nenhuma tabela é removida
  nesta revisão. O próximo lote candidato são as duas tabelas antigas
  de liquidação; a inspeção confirmou uma chave estrangeira entre elas.

## 14/12/2026 — Preparação da retirada das liquidações legadas

- PR #106 integrado no merge `994f1dd`, sem alteração no banco.
- A retirada das duas tabelas antigas foi isolada em scripts manuais,
  com validação de dados e dependências, reversão da estrutura e testes
  descartáveis. O histórico de acertos atual não é parte da retirada.
- A execução no banco live depende de aprovação da revisão e de nova
  checagem das pré-condições. Sem custo adicional ou alteração em dados
  financeiros. Veja o [roteiro](inventario-banco-legado.md#lote-de-liquidação-proposta-de-retirada).

## 14/12/2026 — Limpeza dos saldos legados em revisão

O [PR #107](https://github.com/br-mendes/Divvy/pull/107) chegou aos dois domínios
na revisão 2a7dd1a. A ausência das duas tabelas vazias antigas de liquidação
foi confirmada no catálogo. Despesas, recorrências e acertos atuais permaneceram.
O próximo lote prepara somente a retirada de public.user_balances, vazia e
sem consumo no código atual. A execução manual e a reversão do esquema estão
no [inventário](inventario-banco-legado.md#lote-de-saldos-retirada-proposta).
Nenhum dado é apagado; a retirada fica pendente de aprovação da revisão testada.

## 14/12/2026 — Recorrência legada em revisão

A versão 13ef2c9 ([PR #108](https://github.com/br-mendes/Divvy/pull/108))
chegou aos dois domínios. A remoção de user_balances foi conferida e as
tabelas financeiras ativas permaneceram. O lote seguinte prepara a retirada
de recurring_expenses e da coluna expenses.recurring_expense_id, sem alterar
o fluxo atual. Ver [escopo e reversão](inventario-banco-legado.md#lote-de-recorrência-retirada-proposta).
A remoção não foi aplicada ao banco live.

## 14/12/2026 — API antiga de pagamentos em revisão

O [PR #109](https://github.com/br-mendes/Divvy/pull/109) chegou aos dois
domínios na versão 2a9ba9e. A tabela de recorrência antiga e sua coluna
na tabela de despesas foram removidas. O catálogo confirmou as
estruturas ativas preservadas.

A revisão seguinte remove quatro rotas antigas de escrita (criar pendência,
marcar como enviado, confirmar e rejeitar) e o componente sem importadores
que ainda referenciava a API. A tabela transactions segue no banco.
O registro de acertos confirmados e a API separada de pagamentos de grupo
não mudam. Ver [inventário](inventario-banco-legado.md#tratamento-de-transações-antigas).

## 14/12/2026 — Próxima rodada em três frentes

1. **Transações:** o PR #110 foi publicado nos dois domínios sem alterar o
   banco; restaram main e integrate/all-prs. A retirada manual de
   transactions foi preparada em etapa separada. Não executada no live.
2. **Auditoria:** preservar os registros de métodos de pagamento. Antes de
   acionar as rotinas antigas, conciliar a tabela que elas usam com a tabela
   usada pela interface e revisar o acesso. audit_logs continua preservada.
3. **Main:** a comparação do PR #93 não justifica portar a migração antiga.
   Registrar como tarefas separadas a revisão das regras de edição/exclusão
   de categorias e a retirada do endpoint genérico de despesas que não
   processa gravações. Não mesclar os PRs #55 ou #93 neste lote.

## 14/12/2026 — Permissões e respostas falsas de sucesso

O PR #111 foi publicado nos dois domínios. A tabela vazia transactions foi
retirada sem alterar acertos, despesas, recorrências ou auditoria.

- A exclusão de categorias só confirma sucesso quando o banco devolve a
  linha removida. Sem linha, responde 404 sem expor se existe outro registro.
  Não altera políticas nem papéis do grupo.
- A rota genérica /api/expenses deixa de responder sucesso sem persistir.
  As rotas de despesas por grupo continuam responsáveis por gravar dados.
- A [manutenção manual](../supabase/maintenance/restrict-legacy-payment-functions.sql)
  restringe duas funções antigas de métodos de pagamento a identidades
  autorizadas. Sem alteração de código dessas funções, dados ou tabelas.
  Não redireciona a interface para as rotinas antigas. A aplicação do SQL no
  live exige aprovação do escopo; não é migration automática. Em caso de
  incompatibilidade, investigar o consumidor e restaurar apenas o acesso
  estritamente necessário; não reabrir o acesso anônimo automaticamente.

## 14/12/2026 — Edição de categorias e métodos de pagamento

O PR #112 foi publicado e a restrição anônima foi confirmada. A branch
temporária foi descartada depois de checar integração e dependências.

A próxima rodada ajusta o CRUD de categorias às colunas detectadas,
preserva o valor padrão de ordenação na criação e exige que a edição
confirme a linha alterada. A edição de métodos de pagamento deixa de
enviar um timestamp inexistente e mantém a consulta limitada ao dono
e ao método. Sem alteração no banco ou nas políticas de acesso.

A auditoria dos métodos fica separada. O registro antigo e a tabela
canônica vinculam o dono por caminhos distintos, incluindo exclusão
em cascata. Um gatilho novo não pode impedir a exclusão de contas,
reintroduzir identificadores desnecessários ou registrar chaves Pix,
documentos ou dados bancários. É preciso definir retenção e testar a
exclusão de conta antes de ativá-lo.

## 14/12/2026 — Validação de categorias e remoção de métodos

O PR #113 foi publicado nos dois domínios sem alterar banco, permissões
ou auditoria; a branch integrada foi descartada. A remoção de um método
agora exige confirmação do ID removido, consulta pelo método e dono, e
não retorna os dados bancários. A interface mantém a linha se a remoção
não acontecer. A validação de categorias rejeita valores fora do contrato
antes da escrita, sem alteração de papéis.

A auditoria continua fora do banco live neste lote: o ensaio de exclusão
de conta usa somente dados fictícios, e não altera a política de retenção.

O ensaio confirma que um gatilho genérico de remoção pode reverter
a exclusão da conta. No caminho alternativo, a remoção explícita e
o evento mínimo são atômicos, e a conta excluída leva consigo
os métodos e eventos antigos. O ensaio não reproduz autenticação
ou concorrência real, não cria um endpoint e não instala retenção nova.

## 17/12/2026 — Administração e respostas simuladas (em revisão)

Base de homologação de371ad, PR #161. As rotas de estatísticas, usuários,
grupos, situação de usuário e resolução de chamado devolviam sucesso sem
executar a operação. A revisão passa a responder 501 sem cache e sem depender
de credenciais. A tela informa indisponibilidade, mantém a consulta de chamados
e retira a ação que simulava resolução por exclusão. Remove a exceção por e-mail
e reinicia o estado visual ao trocar de conta. A checagem visual do perfil não
substitui autorização no servidor. A implementação dos serviços, MFA, perfis e
auditoria permanece pendente. Sem migração, serviço pago ou publicação.

Teste local em Node 24 com tests/admin-unavailable.test.mjs, seis casos aprovados.
Validar também a integração no workflow do PR e a troca de contas em homologação.
Para reverter, reverter o commit após verificar que a versão de destino não
reintroduz confirmações falsas. Manter as operações suspensas se necessário.

## 17/12/2026 — Estatísticas administrativas • D305, D311, D312

No PR 162, somente GET /api/admin/stats evoluiu de indisponível para consulta.
As outras quatro rotas continuam com 501. O servidor valida a sessão pelo
Auth, exige e-mail confirmado, segundo fator (aal2), identidade coincidente,
app_metadata.divvy_role igual a super_admin e perfil ativo com is_super_admin.
O papel adicional é uma convenção nova e precisa ser provisionado por um
responsável autorizado após conferir a titularidade. Não basta o perfil.
Sem MFA e papel válido, manter a recusa. Sem concessão automática neste PR.

Os indicadores contam perfis, grupos e grupos sem encerramento nem arquivamento.
As consultas independentes podem refletir instantes diferentes. Verificar em
homologação a definição de ativo e a consistência com massa conhecida.
Respostas privadas sem cache. Sessão ausente ou inválida retorna 401, acesso
negado retorna 403 e falha de dependência retorna 503. O sucesso retorna 200.
Não há mudança de banco ou de plano.

Em Node 24, 32 testes da rota com fetch isolado e cinco de regressão passaram.
Cobertura local de linhas, funções e ramos de route.ts em 100% com:
```sh
node --test --experimental-test-coverage --test-coverage-include='app/api/admin/stats/route.ts' --test-coverage-include-all --test-coverage-lines=100 --test-coverage-branches=100 --test-coverage-functions=100 tests/admin-stats.test.mjs
```
O smoke de Next verifica a recusa sem sessão. Ainda validar em prévia com
sessões reais, troca de conta, MFA, carregamento, erro, foco e telas pequenas.
Para voltar à contenção, reverter apenas esta revisão no PR, preservando a
resposta 501 da revisão anterior. Aguardar aprovação do novo SHA.

## 17/12/2026 — Login administrativo com segundo fator e provisionamento (PR 162)

D216, D308, D311. A tela só monta o painel após resposta autorizada do
servidor para o token atual. O perfil precisa estar ativo, com e-mail
confirmado e is_super_admin. Antes de liberar dados, exigir aal2 e o
papel super_admin em app_metadata.divvy_role. Cadastro de TOTP por si
só não concede o papel. A API continua exigindo autorização a cada leitura.
Não alterar políticas nem conceder privilégios via cliente.

### Homologação isolada
1. Em prévia protegida, usar perfil de teste previamente habilitado. Entrar em
/admin, escolher Cadastrar autenticador, ler o QR exclusivamente no aparelho
do titular e informar os seis dígitos no próprio Divvy. Não anexar QR ou
códigos à documentação. Se já houver TOTP, selecionar o fator existente.
2. Antes do provisionamento, confirmar tela de acesso pendente, sem estatísticas.
O operador autorizado deve conferir por uma fonte independente o UUID e o
e-mail exato do titular e se o fator foi registrado por ele. Não confiar
somente no perfil. Não executar a partir de formulário ou automação pública.
3. Em terminal protegido Node 24, injetar pelo cofre de segredos
NEXT_PUBLIC_SUPABASE_URL (origem https do projeto supabase.co sem barra final),
SUPABASE_SERVICE_ROLE_KEY, DIVVY_ADMIN_ID e DIVVY_ADMIN_EMAIL. Nunca
colocar chave no navegador, comando, log ou repositório. Executar
`node scripts/admin-provision.mjs` para prévia sem gravação. Só após autorização
individual do superadministrador executar `node scripts/admin-provision.mjs --apply`.
O script confere a conta novamente após gravar. Em falha verificar estado antes de
tentar novamente. Limpar as variáveis ao terminar.
4. Verificar novamente ou iniciar nova sessão com MFA. Conferir os três totais
contra a massa de teste. Repetir com perfil suspenso, usuário comum, código
inválido e troca de sessão. Validar teclado, leitor de tela e tela estreita.
5. Para revogar o acesso, o responsável deve retirar apenas divvy_role via
Admin API e revogar sessões, preservando os demais metadados. Verificar recusa.
Reverter o código não reverte um papel nem remove o autenticador da conta.

Sem alteração real de conta, plano, banco ou publicação nesta revisão.
O utilitário é destinado ao provisionamento inicial supervisionado. O painel
de perfis e auditoria integral continuam no lote 05. Não publicar até aprovação
da revisão. Testes locais em Node 24, com Supabase simulado:
```sh
node --test --experimental-test-coverage --test-coverage-include='app/api/admin/stats/route.ts' --test-coverage-include='scripts/admin-provision.mjs' --test-coverage-include-all --test-coverage-lines=100 --test-coverage-branches=100 --test-coverage-functions=100 tests/admin*.test.mjs
```

## 18/12/2026 — Entrada administrativa após o PR 162

O PR 162 foi integrado em cb421c81 e a Vercel confirmou os dois domínios.
Na sequência, o teste da volta do login identificou que o middleware fazia
uma consulta a uma tabela ausente, admin_users, e redirecionava para a capa
antes da etapa de MFA. A entrada autenticada em /auth/login também perdia
o destino administrativo.

Mantida a exigência de sessão. Somente o destino administrativo exato
substitui /groups no retorno de uma sessão existente. A tela de /admin
não monta o painel antes da resposta autorizada de /api/admin/stats.
A API mantém as validações de perfil, MFA e papel. Não conceder permissões
pelo middleware. O retorno de Google e senha já preserva o destino.

Dois casos falharam na versão anterior com serviços simulados e passaram
após a correção. Rodar node --test tests/admin*.test.mjs e verificar
também em sessão real as etapas de cadastro e liberação, além da recusa
para conta comum. Sem alterações de banco ou custo adicional.
Reversão pelo commit desta entrega restaura o bloqueio anterior.

## 24/12/2026 — Contrato do suporte público

A página /support orienta o usuário a consultar o FAQ ou abrir um rascunho
no e-mail; não dispõe de envio automático. A rota antiga /api/support,
porém, retornava 200 com ok:true quando havia uma chave de serviço, sem
registrar ou entregar mensagem; sem a chave retornava 500 em inglês.

A rota devolve 501, ok:false, mensagem em português e Cache-Control:
no-store para GET, POST, PUT, PATCH e DELETE, independentemente de variáveis
de ambiente, sem acessar o banco ou o provedor. O FAQ e os rascunhos não
mudam. Teste focal cobre os cinco métodos com e sem chave fictícia; o smoke
HTTP verifica também a página pública. Nenhuma credencial, dado real,
migration, plano pago ou publicação faz parte desta revisão. A implementação
real do formulário de suporte permanece pendente. Para desfazer, reverter
somente este commit (o comportamento antigo não confirma entrega).

### Complemento — destinatários oficiais de atendimento e privacidade

Bruno confirmou em 24/12 os três endereços em uso. Suporte e denúncias
de uso indevido da conta nos Termos apontam para suporte@divvyapp.online;
contato@divvyapp.online é o canal de solicitações de privacidade e direitos.
Os convites automáticos preservam noreply@divvyapp.online como remetente.
Os endereços do domínio homônimo anterior foram retirados do código e dos
testes. O teste dos rascunhos e o smoke validam os destinatários dos links,
sem acionar serviço de e-mail; não comprovam recepção nas caixas.
Nenhuma mensagem de teste, alteração de DNS, configuração de provedor ou
publicação foi efetuada. A revisão continua no PR 168, com aprovação do
novo SHA após CI e homologação pertinentes.

As seis branches temporárias dos PRs 162–167 foram removidas após confirmar
ancestralidade em produção; a remoção das cinco últimas foi especificamente
autorizada por Bruno. Permanecem main, integrate/all-prs (produção) e a
branch do PR 168. Os commits e PRs integrados foram preservados.

## 25/12/2026 — Reconciliação local da homologação financeira

Bruno aprovou a saída voluntária de integrante quitado, preservando o
histórico e revogando o acesso. A partir do pacote privado verificado da
saída, foram reconstruídas as proteções da rodada 14 cujo código não estava
mais disponível no ambiente temporário. Esta revisão não é recuperação
byte a byte daquela rodada e não reaproveita os resultados de cobertura
ou navegador da versão perdida. Nenhuma alteração em produção, GitHub,
contas, pagamentos ou dados reais.

A composição local inclui snapshots coerentes de saldos e exportação CSV,
guarda de escrita e concorrência em grupo arquivado, revisão de despesas
com If-Match, recibos de solicitação e de convite, controle canônico de
acesso, respostas sem falsos sucessos e validações de perfil e acertos.
O período civil final é inclusivo em DATE e timestamp sem fuso; timestamp
com fuso não tem semântica financeira delimitada homologada e permanece
um portão de compatibilidade. Os testes de saída e reentrada não ampliam
permissões do histórico. A previsão de recorrências arquivadas não foi
congelada nem teve sua regra alterada sem decisão expressa.

O ensaio descartável PostgreSQL combina as sete migrations na ordem de
aplicação e verifica integridade, concorrência, reingresso e autorização
simulada de anexos. O build, as verificações HTTP anônimas e a cobertura
de testes não substituem Supabase Auth/PostgREST/Storage real, homologação
com contas distintas, navegador e revisão de esquema/ACL/RLS. Operações
não implementadas retornam indisponibilidade em vez de recibo falso.
Edição de despesa continua sem entrada ativa na interface.

O pacote privado deve conter o código e patch completos, hashes e
evidências da árvore exata; não publicar sem nova aprovação do SHA e sem
backup restaurável. Permanecem os portões indicados em
[homologação local](homologacao-reconciliada-local.md).

### Preparação de PR para homologação live (25/12/2026)

Bruno solicitou uma PR apta para teste live, sem autorização de promoção.
O backend autenticado foi exercitado localmente com binários oficiais
Supabase Auth v2.200.0/PostgREST v18.0, PostgreSQL descartável e aplicativo
Next real: login por senha com três contas fictícias e tokens do Auth,
cookies SSR, saldo/CSV, permissões, histórico após saída e reingresso.
Não comprova MFA/Google/SMTP/Storage ou aceitação visual hospedada.
O runner de provedores separado documenta o procedimento e hashes oficiais.

O ensaio aplicativo anterior + schema migrado provou que a simples
reversão para a versão publicada não recupera saldos históricos após uma
saída quitada; o plano passa a exigir contenção/forward-fix e preservar dados.
A pré-verificação somente leitura do schema rejeita variantes
incompatíveis antes e depois das sete migrations. A decisão sobre
previsão arquivada legada permanece pendente para a promoção.

Proteção de PR: deploy Git automático desabilitado somente para a branch
temporária da homologação, guard de build para Preview isolado, nenhum
segredo de envio de e-mail herdado e recuperação de senha da prévia não
pode apontar para produção. CI de PR inclui matriz HTTP de dois perfis.
Inter Latin oficial, binário idêntico ao preload anterior e licença OFL
intacta, é servida localmente para tornar o build independente de Google
Fonts. Sem alterações remotas de configuração, banco, dados ou domínio.
Veja [Preview isolado](preview-homologacao-isolada.md), [rollout](rollout-financeiro-candidata.md),
[preflight](reconciled-live-preflight.md) e [roteiro UAT](uat-preview-segura.md).
