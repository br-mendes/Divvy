# Homologação integrada e plano de implantação / recuperação

**Somente preparação de PR de homologação.** Não é autorização para merge, deploy de produção, aplicação de migration em banco com dados reais, alteração de configuração ou cobrança. A base publicada ensaiada foi `b5b4e537ac2eba76fed6f81135e0eaa24465faf0`. A fonte local ensaiada tinha árvore Git `46bab66b6caa8d7b057ca6e952f7b30952feca6e`, antes de acrescentar este teste/documentação. Repetir a prova no SHA final do PR.

## Compatibilidade comprovada e o que não é reversível com troca de frontend

A atualização não é apenas visual. Os sete arquivos SQL alteram contratos de autorização, escrita e leitura e introduzem o histórico de saída. Um deploy antigo ligado a um banco atualizado **não** é alternativa de recuperação funcional segura:

| Aplicativo e esquema | Prova local | Consequência |
|---|---|---|
| b5b4e53 + esquema anterior | Rota antiga de saldos devolveu 200 para dois membros quitados | Base de comparação apenas; não certifica ausência dos defeitos antigos |
| b5b4e53 + sete migrations, antes de nova saída | DELETE direto de vínculo do próprio membro negado; RPC antigo de edição sem revisão negado por `P1480`; handler antigo reporta HTTP 500 | Janela de versões mistas já interrompe essas operações |
| b5b4e53 + sete migrations, após a saída legítima de membro histórico quitado | 409 na rota antiga de saldos: o cálculo antigo usa apenas membros atuais; despesa, rateio e acerto continuam registrados | Reverter só o app perde a leitura correta do histórico |
| Candidata + sete migrations | HTTP 200, dois saldos zerados, ex-integrante identificado sem reativar seu acesso | Fluxo novo preserva histórico financeiro |
| Candidata + RPCs novos ausentes (simulação do erro PostgREST do esquema antigo) | 9/9 rotas retornaram 503, no-store, sem consultas/escritas alternativas; CSV sem download | Falha explícita segura nessas rotas; não autoriza usar a candidata em banco antigo |

A prévia utilizou PostgreSQL 17 descartável, dados de teste, SELECTs nativos sob RLS e os handlers TypeScript reais da base e da candidata com adaptador de teste. O schema antigo não contém os RPCs de leitura/saída/revisão/convite novos. Em novo schema, a saída foi autorizada pelo RPC, não por DELETE direto. No teste, a despesa de R$ 20,01, suas duas parcelas de R$ 10,00 e R$ 10,01 e o acerto confirmado de R$ 10,01 ficaram exatamente iguais enquanto o conjunto de membros ativos se reduziu. A versão nova os concilia; a antiga não consegue fazê-lo. O usuário antigo também perde a possibilidade de editar sem a revisão. Nenhum fake `200` deve ser reinterpretado como êxito.

As rotas novas em falta de RPC foram saldo, CSV, situação e execução de saída, leitura/edição de despesa, substituição de rateio, prévia e resgate de convite. As rotas que **não** dependem desses RPCs (por exemplo criação de grupo ou criação de despesa por contratos antigos mantidos) podem continuar escrevendo. Isso não é compatibilidade integral, nem um bloqueio geral de escrita. A versão antiga também mantém leitores paginados/múltiplos snapshots e stubs antigos que não são um rollback seguro.

Reprodução manual, sem usar banco ou credenciais do ambiente:

```bash
# Node 24 / PostgreSQL 17, dependências instaladas do lockfile.
# O argumento deve ser um checkout local limpo no SHA publicado exato.
bash tests/db/rollout-compat.sh /caminho/checkout-b5b4e53
```

O teste valida o SHA anterior e que os seus arquivos rastreados estejam limpos, cria e remove um cluster local, usa a sequência da fixture integrada, não consulta provedores. Usa o erro simulado `PGRST202` para mostrar a reação dos handlers novos; não prova que um PostgREST real está respondendo ou que sua cache de schema foi atualizada. A suíte independente de integração `bash tests/db/reconciled-finance.sh` cobre os locks, saldo/CSV antes/depois de saída/reentrada, encerramento, CAS e acesso sintético aos objetos. Não representa Auth/MFA/Storage real, nem corrupção ou divergência confirmada de dados reais.

## Candidata apta para teste live, não para publicação

1. PR em rascunho para revisão, base `integrate/all-prs`; não fazer merge ou promover o preview para o domínio. Antes de disponibilizar qualquer preview, confirmar a proteção de acesso e **projeto Supabase de teste distinto**, com credenciais de preview restritas e dados fictícios. Nunca reutilizar secrets/URL da produção no preview. Verificar o destino real pelo identificador do projeto; variáveis iguais em nome não implicam isolamento. Não adicionar projeto, cobrança, plano ou infraestrutura sem autorização. Sem ambiente isolado autorizado, marcar teste live pendente; não usar produção para contorná-lo.
2. Inventariar schema e ACL reais de teste antes da migration: relações, FKs, triggers, políticas RLS e grants (inclusive funções, schema privado e buckets legados), dados existentes incompatíveis, tipos de data e moeda. O preflight de saída é deliberadamente fail-closed. Para CAS, o schema `divvy_revision_private` **não deve estar entre os schemas expostos no Data API**; o helper interno só atende os wrappers e não constitui um contrato público. Não alterar ACL/RLS para fazer o teste passar. Conferir se as funções efetivamente executam com os privilégios previstos. Captura de schema e backup privados sem segredos do usuário em artefatos públicos.
3. Ensaiar no projeto isolado a sequência exata (cada arquivo tem sua própria transação): `20261225023000_member_departure_history.sql`, `20261225024000_balance_snapshot.sql`, `20261225024500_expense_csv_snapshot.sql`, `20261225025000_guard_archived_financial.sql`, `20261225025500_expense_revision.sql`, `20261225030000_membership_receipts.sql`, `20261225030500_invitation_receipts.sql`. Arquivos antigos também precisam corresponder à base esperada. Registrar hashes e os arquivos efetivamente aplicados. Não assumir que uma aplicação parcial é reversível ou simplesmente reaplicar todos os SQLs; em falha, interromper tráfego e conferir o estado/migration aplicada, tratar a causa e ensaiar a correção.
4. Ativar a candidata somente contra esse schema atualizado. Confirmar cache de schema PostgREST e retorno dos RPCs com sessões reais de teste. Validar em navegador: criação de grupo/despesa, tentativa idempotente, concorrência CAS, grupos com e sem acertos, exportação completa (incluindo o limite de transporte), convite dos participantes sintéticos, perda de acesso de ex-integrante, reingresso, histórico, anexos (metadados, bytes, links novos, recusas; links já emitidos dependem da expiração), acesso negado e tratamento de falhas. Não habilitar interface de edição ou recursos experimentais não aprovados. Não disparar e-mail de terceiros, fazer operações financeiras reais ou restaurar backups sobre produção.
5. A regra da previsão de recorrências arquivadas continua pendente; não confundir a autorização de saída individual com a decisão sobre congelar/recalcular previsão. A aceitação de `TIMESTAMPTZ` delimitado, completude de RLS, grants do schema privado e transportes autenticados permanece bloqueada até teste no ambiente real de homologação. Os protocolos de conta global/remoção administrativa não foram autorizados pelo aceite de saída voluntária.
6. Registrar separadamente o resultado por SHA, os testes realmente exercitados e as limitações. A existência de PR ou preview READY não significa homologação, nem concessão de permissão para publicar.

## Janela de implantação futura (somente após aprovação específica)

- Antes de qualquer alteração real, comprovar backup **restaurável e coerente** do banco e Storage em ponto estável. Identidades Auth, ACLs, links e arquivos têm ciclos próprios. Registrar o SHA de produção ativo, configuração relevante, versão PostgreSQL, inventário e hashes das migrations. Preparar uma revisão de contenção/forward-fix testada.
- Não deixar a aplicação publicada antiga atendendo APIs com o schema em transição. Suspender os fluxos financeiros/membership/convites/conta/anexos e as mutações concorrentes, inclusive sessões abertas antigas e outros clientes autorizados no Data API. Se não há como garantir esse bloqueio, não iniciar a implantação. Um preview isolado permite estudar o procedimento sem afetar a produção.
- Aplicar uma migration por vez na ordem documentada e verificar cada resultado; se uma falhar, manter bloqueio, não iniciar app candidato contra schema incompleto. Conferir que o schema do Data API conhece os contratos recém instalados, sem expor schema privado. Após término, implantar unicamente o SHA aprovado. Validar o fluxo autenticado antes de abrir tráfego; após abertura, observar erros e contagens. Não abrir em paralelo versões incompatíveis.
- Não considerar `200` público, build/CI verde ou rollback de alias um sinal de consistência do banco.

## Recuperação sem desfazer história

1. Uma discrepância de aplicação na candidata exige contenção dos fluxos afetados (resposta clara 503/no-store) e investigação/forward-fix sobre o **schema novo**. Preservar identidade histórica, registros financeiros, revisões, acertos, pedidos, convites, chaves idempotentes e anexos. Não apagar registros nem desabilitar as políticas/guards para recuperar funcionalidade.
2. Se foi necessária recuperação de front-end, usar uma versão de contenção **já validada contra o schema atualizado** que mantenha os contratos novos ou suspenda explicitamente os recursos incompatíveis. A versão b5b4e53 não é essa versão: além do saldo antigo retornar 409 após saída, os seus leitores financeiros podem misturar versões e seus stubs podem emitir falso sucesso. Rotas de saldo/CSV/edição/saída/remoção/convite e outras mutações incompatíveis devem permanecer indisponíveis enquanto não houver correção segura. Uma reversão de alias que reativa tais chamadas não é autorizada por este plano.
3. Se falha ocorrer antes de ativar os novos fluxos, não presumir que nenhum cliente escreveu; conferir os registros/migrations e manter a janela fechada. Se houver falha em uma migration aditiva, verificar seu estado e corrigir em avanço com revisão explícita. Nenhum `DROP TABLE` de histórico/revisões, `DELETE` de registros históricos ou restauração do backup sobre dados mais novos faz parte de rollback.
4. Recuperar um backup antigo em ambiente **separado** pode ser útil para diagnóstico. Substituir dados reais pela cópia antiga exige nova decisão de recuperação, inventário e preservação das alterações legítimas posteriores; não é um procedimento automático nem foi ensaiado em produção. O caminho preferido é preservar as migrations e entregar forward-fix testado.

## Reaproveitamento do ambiente live

O diagnóstico somente leitura e os arquivos de manutenção específicos para
a relação ausente estão em [Homologação live no ambiente existente](homologacao-live-ambiente-existente.md).
Isso não autoriza Preview compartilhada, merge ou aplicação SQL sem os gates
de recuperação e contenção da janela coordenada.
