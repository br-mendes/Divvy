# Gate de homologação: previsão de recorrência de grupo arquivado

**Estado:** reprodução local concluída na árvore reconciliada
`46bab66b6caa8d7b057ca6e952f7b30952feca6e`. A regra de negócio
(congelar a previsão no fechamento ou recalcular pelo quadro atual de
integrantes) ainda requer decisão do proprietário do produto. O teste
documenta o comportamento observado; não transforma esse comportamento em
requisito aprovado nem altera o código da projeção.

## Evidência nativa

Com PostgreSQL 17 e a sequência exata das sete migrations da candidata,
rode `bash tests/db/archive-projection-gate.sh`. Esse comando cria e remove
um cluster exclusivamente descartável, usando dados fictícios. Não acessa
Supabase hospedado, e-mail, domínio nem dados de usuários.

| Cenário | Resultado medido |
| --- | --- |
| Estado legado, antes das sete migrations: membro sai pelo caminho de autoexclusão anterior, apesar da regra ativa que o refere. Migrações aplicadas e grupo não fixo encerrado com saldo quitado. | 12 linhas de previsão, R$ 120,12. |
| Novo integrante sem regra própria/referência recebe convite válido após arquivamento. | As mesmas 12 linhas e R$ 120,12. |
| Ex-integrante legado referido pela regra ativa recebe e resgata convite válido. | 24 linhas, R$ 241,44. O cálculo usa vínculo atual; despesas, rateios, acerto confirmado, CSV e registros de regras **idênticos** antes/depois. |
| Integrante da nova saída aprovada com regra ativa tenta sair. | Recusa P1511. Após o responsável pausar a regra, saída válida registra uma única identidade histórica. |
| Ex-integrante com identidade histórica tenta acessar a previsão, saldos, escrever despesa, se reinscrever diretamente ou emitir convite. | Operações recusadas. Somente receipt de saída da própria conta permanece consultável. Responsável continua vendo a identidade histórica. |
| Ex-integrante da nova saída retorna por convite válido depois de arquivamento. | Reentrada canônica única; regra pausada mantém-se pausada e a previsão conserva as 12 linhas/R$ 120,12. |

O primeiro cenário é um estado que podia ser produzido no fluxo **anterior**
e que ainda pode existir em bancos migrados. Não foi necessário desligar
gatilhos ou contornar as regras da candidata para reproduzi-lo. O novo fluxo
aprovado impede saída quando há recorrência ativa envolvendo a pessoa. Isso
reduz a chance de novos estados desse tipo, mas não prova que o banco real
não possua regras legadas.

O frontend atual usa os integrantes atuais para rótulos, filtro e lista de
totais. Um novo integrante sem referências pode aparecer com zero, mesmo sem
alterar as linhas agregadas da previsão. Se for escolhida a regra de
congelamento, é preciso capturar também o quadro mínimo de participantes e
a data de referência (não só os valores), manter a autorização segundo os
vínculos atuais, distinguir “capturado vazio” de “não capturado” e não
reconstruir como se fosse original o fechamento legado sem captura.

## Checklist de teste live (preview isolado, contas e dados de teste)

- [ ] Verificar que a URL/credencial do projeto Supabase usada pelo Preview
      é a do ambiente descartável autorizado, nunca a do banco com dados
      reais. Validar migrations/ACL/RLS e a definição da função
      `divvy_project_recurrences`. Não semear dados legados em produção.
- [ ] Rodar com `DIVVY_RECURRING_RULES_ENABLED=1` **somente** no Preview
      destinado ao ensaio de fechamento/previsão, com
      `DIVVY_RECURRING_ENABLED=1` para as regras pessoais e
      `DIVVY_SETTLEMENT_LEDGER_ENABLED=1` para acertos. Esses controles
      são de servidor; não modificar a configuração de produção.
- [ ] Em grupo de teste, criar despesa em BRL, confirmar acerto sintético,
      criar regras pessoais e tornar o grupo não fixo quando aplicável.
      Encerrar por usuário autorizado. Comparar saldo, linhas da previsão
      por mês, nomes/UUIDs, filtros e CSV. A previsão não cria despesas.
- [ ] Testar antigo estado de dados usando fixture isolada de pré-migration
      (não forçar saída inválida). Antes da reentrada: R$ 120,12. Novo membro
      sem referências: total fica R$ 120,12. Ex-membro de regra legada:
      comportamento atual R$ 241,44. Fotografar as linhas e conferir
      o estado real de `expenses`, `expensesplits`,
      `divvy_settlement_payments` e `divvy_expense_schedules`, sem
      operações financeiras reais.
- [ ] No fluxo novo: regra ativa impede saída; pausar por responsável, sair
      após saldo quitado/sem pendências. Autenticar como ex-integrante e
      verificar HTTP 403 na previsão e nos saldos, negação das escritas,
      e reconciliação exclusiva da própria saída sem acesso ao grupo.
      Reentrar por convite de teste corretamente endereçado e confirmar uma
      única identidade atual, nenhuma regra reativada e projeção estável.
- [ ] Testar usuário não autorizado e convite de outro destinatário. Não
      encaminhar link de convite nem solicitar tokens por mensagens.
- [ ] Conferir página de grupo arquivado, botão “Atualizar previsão”, totais,
      nomes e filtros após reentrada. A previsão deve se comportar de acordo
      com a decisão explícita sobre congelamento ou recálculo.
- [ ] Registrar o resultado do comportamento escolhido, o SHA aprovado e
      a confirmação das contas de teste. Não marcar o gate PASS de produto
      apenas porque a reprodução nativa foi concluída.

## Isolamento e critério de promoção

Pode-se preparar a PR em rascunho/Preview e executar os testes que
independem desta escolha. Em um Preview somente de outros fluxos,
`DIVVY_RECURRING_RULES_ENABLED=0` desabilita a tela e a rota de projeção
e também a conclusão com conferência, a edição de grupo fixo e o painel
mensal associado. **Não existe flag exclusiva da previsão arquivada**.
Essa flag não revoga a RPC, nem desliga os gatilhos, nem protege um banco
compartilhado; não substitui ambiente isolado.

Promoção para produção fica condicionada à decisão e aos testes acima.
Se o proprietário optar por recálculo, a política de rótulos/participantes
e a alteração de previsão precisam ser aceitas expressamente; congelamento
exige implementação e nova revisão. Este gate de produto não impede
abrir a PR destinada à homologação isolada com pendência claramente
declarada. Nenhuma alteração de regra, permissão, ambiente hospedado,
dados atuais ou publicação foi feita por este ensaio.
