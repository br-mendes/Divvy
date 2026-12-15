# Escolha de grupo, membros e previsão de recorrências

Base: PR #153 ativo na homologação live, commit `998f1f6b44d16f264b131e15123ef647fd69c797`.

- **Escolher grupo para despesas e saldos:** busca e filtro por situação, com descrição para distinguir grupos parecidos. Ao lançar uma despesa, só aparecem grupos confirmados como ativos. Uma falha na listagem permite tentar novamente sem perder o foco.
- **Membros:** se a resposta de remoção não for conclusiva, o painel bloqueia o reenvio para aquela pessoa e oferece nova leitura da lista do próprio grupo. O motivo digitado é limpo depois da solicitação, e o painel não trata uma falha de consulta como confirmação de saída.
- **Grupos arquivados:** a previsão mostra o subtotal do mês escolhido separado do total do intervalo, preserva a expansão dos meses fora do filtro e pode ser atualizada sem perder a seleção. Sessão expirada, falta de acesso e previsão indisponível são informadas separadamente, sem manter os valores anteriores na tela.

Sem alterações nas APIs, no banco, nas permissões, nos cálculos ou nos custos. Reversão por PR de revert, sem intervenção no banco. A publicação depende de aprovação explícita da versão testada.

Validação: testes Node, tipos, build, smoke HTTP, PostgreSQL local descartável e ensaios dos fluxos em tela móvel e desktop com dados fictícios.
