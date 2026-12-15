# Lista de grupos, histórico de acertos e perfil

Base: PR #152 ativo na homologação live, commit `33c400fc9ead82d16f1ae59c5faad7217bcaa041`.

- **Grupos:** atualizar sem recarregar a página, preservar busca, filtros e ordenação; manter visível o tipo selecionado se ele não estiver mais na listagem; posicionar o foco nos resultados após mudar de página e no campo de busca ao limpar filtros. Erros não continuam exibindo dados da resposta anterior.
- **Pagamentos:** separar filtros da página de filtros do histórico todo e voltar diretamente à primeira página. Quando a consulta falhar temporariamente, mostrar apenas a última leitura da mesma página, sem totais nem ações; sessão encerrada, acesso negado ou página indisponível ocultam os dados anteriores.
- **Perfil:** antes de voltar ao painel, avisar sobre edição local ou resultado de envio não confirmado. Uma solicitação ainda em andamento precisa terminar primeiro. A verificação de nome explicita o valor atual quando diferente, e descartar uma alteração devolve o foco ao campo.

Sem alteração na API, nos cálculos, nas permissões, no banco ou nos custos. Reversão por PR de revert sem intervenção no banco. A publicação depende da aprovação explícita do SHA verificado.

Validação: regressões em Node, tipos e build, smoke HTTP com e sem recursos financeiros, PostgreSQL descartável e ensaios das telas com dados fictícios em resoluções móvel e desktop.
