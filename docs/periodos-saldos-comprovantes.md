# Períodos, saldos e comprovantes

Base: PR #151 publicado na homologação live, commit `fa3fa12132c959dd321f74e985ddc98dc13ef66f`.

- **Links com período:** despesas, saldos e CSV do período da tela não caem silenciosamente em outra faixa quando o link traz datas repetidas, inválidas ou invertidas. O seletor explica o problema e mantém a guia atual ao corrigir. Datas abertas continuam válidas; os atalhos usam Brasília.
- **Saldos:** atualização manual sem cache, atalho para conferir pagamentos quando o cálculo inclui acertos confirmados e limpeza da busca/filtro sem alterar ordenação ou cálculo.
- **Comprovantes:** após resposta incerta, a lista atualizada confirma pelo caminho exato ou pelo identificador do comprovante, não pelo nome do arquivo. A interface explica quando só permite consulta e organiza o foco e a seleção do arquivo antes do envio.

Sem migração, novos custos, alteração de cálculos ou de permissões. Para reverter, criar PR de revert, sem operação no banco. A publicação depende da aprovação do SHA.

Validação: testes de regressão dos parâmetros de período e das ações, verificação de tipos e build, smoke HTTP com e sem recursos financeiros ativos, PostgreSQL local descartável e ensaios de interface com dados fictícios.
