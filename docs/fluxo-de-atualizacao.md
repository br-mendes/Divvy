# Atualização e limpeza do Divvy

**Regra de publicação.** Testar a atualização, apresentar o resultado a Bruno e aguardar a aprovação explícita da versão avaliada. Só depois integrar na branch que publica na Vercel. Não fazer push direto em produção.

## Branches e ambientes

| Finalidade | Branch | Regra |
|---|---|---|
| Produção | `integrate/all-prs` | Origem do deploy na Vercel em 12/12/2026. Preservar. |
| Atualização em andamento | `refactor/divvy-2` | Associada ao [PR 95](https://github.com/br-mendes/Divvy/pull/95). Manter até concluir a revisão. |
| Padrão do GitHub | `main` | Preservar até reconciliar diferenças, dependências e destino padrão dos PRs. |
| Próximas atualizações | `atualizacao/AAAA-MM-DD-descricao` | Uma por vez, criada a partir da versão publicada. Excluir ao encerrar o ciclo. |

Antes de começar, confira o projeto Divvy, a organização BSED Org, o repositório e o projeto Vercel. Compare o SHA ativo do domínio com o da branch de produção. Se divergirem, registre o motivo e resolva a diferença antes de criar a nova versão. Abrir um PR sem escolher a base pode direcioná-lo para `main`.

## Ciclo de cada atualização

1. **Encerrar a anterior.** Conferir merge, deploy, funcionamento do domínio e registro da decisão. Excluir a branch temporária anterior no GitHub e na cópia local. Se ainda estiver em revisão, continuar nela. Se a versão tiver sido cancelada, registrar o cancelamento, preservar o trabalho que deve permanecer e obter confirmação antes de descartar commits exclusivos.
2. **Criar a nova branch.** Atualizar as referências remotas, verificar alterações locais e criar a branch a partir de `origin/integrate/all-prs`. Não reutilizar uma cópia local desatualizada nem abrir uma segunda linha de desenvolvimento para a mesma entrega.
3. **Implementar.** Fazer commits pequenos e descritivos. Incluir testes de regressão e documentação. Se houver banco, versionar a migration, descrever dependências e reversão e ensaiar com dados isolados. Nunca colocar credenciais, arquivos privados, dumps, identificadores de usuários ou dados financeiros reais no GitHub.
4. **Abrir um PR em rascunho.** Selecionar `integrate/all-prs` como destino. Vincular o problema, o [histórico](historico.md) e o plano de teste. Conferir o diff completo e garantir que nenhum código de outro projeto entrou no PR.
5. **Testar e corrigir.** Aguardar o GitHub Actions do último SHA. Conferir estrutura, tipos, testes, build, banco, migração e recuperação. Testar manualmente o fluxo afetado e os acessos permitidos e negados. Repetir após correções. Não utilizar produção como substituto da homologação.
6. **Dar retorno.** Enviar a Bruno o resumo abaixo com as evidências e o SHA. Distinguir testes aprovados, falhas, testes não realizados e motivos. Indicar se a versão está pronta. Não interpretar silêncio, um pedido de status ou o sucesso dos testes como autorização para publicar.
7. **Aguardar aprovação.** Registrar a decisão no PR. Se houver ajustes, continuar na mesma branch, testar e apresentar nova versão. Se o SHA mudar, inclusive por resolução de conflitos, solicitar nova aprovação para o novo SHA.
8. **Publicar após aprovação.** Conferir a base, o SHA aprovado, o backup e o resultado da integração contínua. Coordenar migrations com o aplicativo conforme o [manual de operação](operacao-financeira.md). Retirar o PR do modo rascunho e fazer merge. Não usar force push nem workflows de integração em massa.
9. **Validar e limpar.** Aguardar a Vercel indicar `Ready` para a revisão integrada. Confirmar o domínio, login e sessão após recarga, grupos, despesas e fluxos alterados. Verificar erros, registrar SHA e deploy no PR. Apagar a branch temporária assim que o ciclo estiver concluído e confirmar a remoção antes de criar a próxima.

### Comandos de preparação

Exemplo para uma próxima atualização, depois de encerrar o PR em andamento. Execute em uma cópia sem mudanças pendentes. Substitua o nome da branch.

```bash
git fetch origin --prune
git status --short --branch
git switch --no-track -c atualizacao/AAAA-MM-DD-descricao origin/integrate/all-prs
git push --set-upstream origin HEAD
```

Use Node 24 e PostgreSQL local compatível. Para conferir a compilação sem serviços reais, use o ambiente fictício de [Divvy checks](../.github/workflows/divvy-checks.yml). Configure também o PATH dos binários de PostgreSQL, Bash e OpenSSL. A suíte de banco cria seu próprio cluster temporário.

```bash
npm ci --ignore-scripts
npm run ci
npm run test:db
git diff --check origin/integrate/all-prs...HEAD
git rev-parse HEAD
```

O GitHub Actions executa as verificações da branch. A aprovação de Bruno e a exclusão de branches são etapas de operação. Este documento não configura regras de proteção, merge automático nem exclusão automática.

### Modelo de retorno a Bruno

> **Atualização e PR** — título, link, commit e branch de destino
>
> **O que mudou** — benefício, comportamento anterior e alteração observável
>
> **Testes** — aprovados, falhos, não executados e respectivas evidências
>
> **Banco e recuperação** — impacto, última cópia restaurada, compatibilidade e reversão
>
> **Custo** — recursos usados e confirmação de que não existe cobrança adicional
>
> **Parecer** — pronto ou bloqueado, riscos e pendências
>
> **Decisão solicitada** — Bruno, aprova publicar o commit indicado na branch de produção?

## Limpeza inicial

O objetivo é remover do GitHub todas as branches temporárias e materiais obsoletos, preservando o histórico e as mudanças que ainda têm valor. Em 12/12/2026 havia 95 branches remotas e nove PRs abertos. O [inventário por nome e commit](inventario-branches-2026-12-12.md) é uma fotografia. Atualizar a comparação antes de qualquer exclusão.

| Conjunto | Quantidade | Tratamento |
|---|---:|---|
| Produção, padrão e atualização atual | 3 | Proteger a produção e o trabalho em curso. Reconciliar `main` antes de decidir seu destino. |
| Integradas sem PR aberto identificado | 64 | Primeiro lote de candidatas à remoção. Confirmar SHA, ancestralidade e ausência de referências em automações, deploys e revisões. |
| Integrada com PR aberto | 1 | Revisar o [PR 54](https://github.com/br-mendes/Divvy/pull/54) e sua base antes de encerrar ou remover a origem. |
| Com commits exclusivos | 27 | Comparar por conteúdo, inclusive squash ou cherry-pick. Migrar mudanças úteis para o ciclo aprovado e só depois remover. Registrar a decisão quando houver descarte. |

### Ordem da limpeza

1. Recontar branches e PRs. Conferir as duas direções entre `main` e produção nos PRs [55](https://github.com/br-mendes/Divvy/pull/55) e [93](https://github.com/br-mendes/Divvy/pull/93). Na revisão, `main` tinha seis commits exclusivos e a produção tinha 129 em relação a ela. Não mesclar automaticamente nem apagar uma delas por semelhança de nome.
2. Revisar os PRs 51, 54, 58, 61, 72 e 74. Fechar os substituídos ou duplicados com referência à decisão e ao PR que preserva o trabalho. Manter o PR 95 durante a homologação.
3. Para cada candidata, confirmar que a ponta ainda é a inventariada. Usar `git merge-base --is-ancestor` e conferir o histórico do PR. Se a ponta tiver mudado, reclassificar. Registrar a lista de exclusões e seus SHAs no PR de limpeza. Remover somente os nomes revisados, em lotes pequenos. Conferir a produção após cada lote.
4. Transferir instruções ainda válidas dos arquivos antigos de upload e deploy para os manuais atuais. Remover arquivos duplicados, exemplos abandonados, scripts de envio antigos e artefatos gerados em PR revisado. Conferir consumidores dos scripts antes de removê-los.
5. Revisar `.github/workflows/integrate-open-prs*.yml`, `github/workflows/` e o deploy de GitHub Pages em `main`. Retirar os fluxos substituídos após confirmar que a Vercel e os checks continuam funcionando. Manter as migrations aplicadas, testes, licenças e evidências de decisões.
6. Avaliar separadamente se `integrate/all-prs` deve se tornar a branch padrão do GitHub. Alterar o padrão ou renomear uma branch exige revisar proteções, PRs e integração da Vercel. A mudança não faz parte da limpeza automática.

Não reescrever o histórico Git para eliminar arquivos antigos. Excluir a branch após a integração conserva o histórico do PR e a versão publicada. Em caso de falha de produção, suspender a limpeza, recuperar a última implantação compatível e registrar o incidente antes de retomar.
