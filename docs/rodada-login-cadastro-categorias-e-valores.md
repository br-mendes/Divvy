# Login, grupo novo, categorias, despesas e saldos

- O login não inicia dois métodos ao mesmo tempo, preserva os campos em caso de falha e mantém a mensagem na tela.
- Na criação de grupos, a interface bloqueia envios duplicados e só navega após uma resposta de criação válida. Se ficar incerto, preserva o rascunho e orienta conferir Meus grupos.
- A busca em categorias ignora acentos, indica coincidências arquivadas e bloqueia a reordenação enquanto o filtro está aplicado.
- A lista de despesas mostra datas e valores no padrão brasileiro e traduz categorias padrão, sem substituir valores ausentes ou inválidos por zero.
- Saldos valida os dados antes de exibir totais e acertos; respostas incompletas permitem nova tentativa.

Sem migração, alteração de autenticação/autorizações da API ou uso de dados reais para testar.
