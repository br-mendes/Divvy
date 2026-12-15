# Bloco de cadastro e navegação

## Criar grupo
1. O cadastro aceita uma descrição opcional pelo contrato existente.
2. A tela informa que Casa permite recorrências enquanto o grupo está aberto, sem expor o controle de grupo fixo redundante.
3. A revisão mostra os dados antes de enviar e permite voltar e editar sem criar um grupo.

## Criar ou editar despesa
4. Atalhos Hoje e Ontem usam o calendário de Brasília no momento do clique.
5. No rateio por porcentagem, a tela indica quanto já foi distribuído, quanto falta e entradas inválidas sem mudar o cálculo do fechamento.
6. Uma atualização de membros ou sessão preserva escolhas explícitas, e o formulário não troca silenciosamente um pagador que deixou de estar disponível.

## Navegar no grupo
7. No desktop, seções têm links que podem ser abertos em outra aba sem perder o período.
8. Voltar e Avançar restauram a seção anterior, no desktop e no seletor mobile.
9. Há atalho por teclado para o conteúdo e o foco acompanha a mudança explícita de seção. A troca de seção nunca reaproveita o comando de abrir uma despesa nova.

Sem migração, alteração de permissões ou custo adicional. Casos de teste usam
grupos e despesas fictícios. Para reverter, reverter o merge deste bloco e
validar a Vercel; não há esquema a restaurar.
