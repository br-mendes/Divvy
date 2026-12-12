# Trabalho no Divvy

Antes de editar, leia [o histórico](docs/historico.md) e [o fluxo de atualização](docs/fluxo-de-atualizacao.md). Para banco e Storage, consulte [o manual de operação](docs/operacao-financeira.md).

- Use uma única branch temporária por atualização. Continue na branch ativa até a decisão de Bruno. Confirme a branch de produção na Vercel. A referência registrada é `integrate/all-prs`, diferente da branch padrão `main`.
- Atualize o histórico a cada entrega, preservando decisões anteriores. Mantenha o PR em rascunho enquanto houver pendências. Não faça push direto na produção.
- Execute os testes pertinentes, `npm run ci` e `npm run test:db` com ambiente local descartável. Para mudanças exclusivamente documentais, confira os links, nomes de branches e coerência do registro. Acompanhe os checks do último commit.
- Informe a Bruno o que mudou, testes e limitações, custos, riscos, reversão, link do PR e SHA. Só publique após aprovação explícita desse SHA. Se houver alteração posterior, teste e apresente a nova revisão.
- Após o merge, valide o deploy da Vercel e o domínio. Registre a entrega e exclua a branch temporária concluída antes de criar a próxima. Preserve o trabalho ainda não integrado. Siga o inventário para a limpeza inicial.
- Mantenha custo adicional zero. Não habilite recursos pagos. Não publique segredos nem dados de usuários. Não aplique migrations em produção sem autorização, backup restaurável e homologação.
