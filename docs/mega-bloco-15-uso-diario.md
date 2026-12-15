# 15 melhorias de uso diário no Divvy

## Despesas
1. Filtro de quem pagou, combinado com categoria, busca e período.
2. Ordenação por data ou valor, mantendo itens com dados indisponíveis ao final.
3. Subtotal apenas dos resultados exibidos, em centavos, sem total parcial enganoso.

## Membros
4. Identificação da própria conta como “Você”, sem opção de autorremoção.
5. Ordem por e-mail ou por data de entrada, com data legível em Brasília.
6. Revisão da remoção com identificação do membro, motivo opcional e confirmação explícita. A verificação de resultado permanece obrigatória.

## Convites
7. Revisão do e-mail e grupo antes de gerar, com aviso de substituição do convite anterior e sem promessa de envio automático.
8. QR disponível sob demanda, pode ser ocultado e mantém a opção de copiar o link.
9. A pessoa convidada revisa o grupo antes de confirmar a entrada e tem acesso direto a Meus grupos.

## Categorias
10. Atalho mostra categorias que correspondem à busca, mas estão ocultas pelo filtro de situação.
11. Opções de cores nomeadas no cadastro e na edição, sem remover a cor personalizada.
12. Categoria recém-salva é exibida e recebe foco depois da confirmação, preservando filtros compatíveis.

## Períodos
13. O histórico pode ser filtrado pelo mês que o intervalo abrange, mesmo quando começou antes.
14. Atalhos abrem despesas e saldos já filtrados pelas datas do período escolhido.
15. Fechamento e reabertura têm revisão explícita do intervalo; a tela bloqueia uma segunda tentativa de fechar o mesmo intervalo enquanto consta fechado.

Sem alteração de API, banco, políticas de acesso ou serviços pagos. Não muda
o cálculo financeiro nem a política de permissões. A revisão de período confirma
o registro retornado, não garante que cada despesa foi bloqueada ou desbloqueada.
Os fluxos de teste usam identidades e respostas fictícias, sem disparar convites
ou escrever em banco live. Reverter o merge é suficiente para desfazer o lote,
sem mudança de esquema.
