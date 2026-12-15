# Valores, grupos e histórico de acertos

- **Nova despesa:** o campo recebe reais (150 significa R$ 150,00). Aceita vírgula decimal e valores no formato brasileiro, como R$ 1.234,56. Representações ambíguas, como 1.234 sem vírgula, são rejeitadas. O valor é enviado à API como decimal exato; o rateio e a prévia usam centavos inteiros.
- **Meus grupos:** “Todos”, “Ativos” e “Arquivados” podem ser combinados com a busca existente. Arquivamento usa somente o indicador retornado pelo serviço, não a data de encerramento. A lista inicial continua mostrando todos os grupos.
- **Acertos:** validação da página de histórico antes de renderizar. Uma resposta incompleta não aparece como histórico vazio nem libera ações nessa página; o usuário pode recarregar.

Só alterações de aplicação. Não há migração, mudança de acesso nem execução no banco de homologação. Se necessário, reverter o commit normal de integração restaura o comportamento anterior.
