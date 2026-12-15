# Ordem de categorias e métodos de pagamento

A troca de posições usa uma operação indivisível. Ela confere as duas
posições exibidas, recusa conflito, empate ou um par que não é vizinho,
e aplica a mesma política de acesso usada pelas edições de categorias.
O teste descartável simula, entre outros casos, permissão insuficiente
para apenas uma das mudanças e confirma que nenhuma posição é gravada.

A função adicional deve ser aprovada e instalada pelo
[script manual](../supabase/maintenance/enable-category-reorder.sql)
antes da publicação da interface. Ela usa as permissões do solicitante
e não altera tabelas, políticas ou dados ao ser instalada. Para reverter,
voltar primeiro à versão anterior do aplicativo; a retirada da função é
uma operação separada e não desfaz trocas legítimas já gravadas.

A lista de métodos de pagamento traz apenas dados de identificação do
método, sem a chave Pix, número de conta, agência ou documento. Os dados
necessários são buscados quando o dono abre um método para editar. Isso
não muda as permissões que governam o acesso aos dados.

Os dois ensaios concorrentes de exclusão de conta e remoção de método usam
somente fixtures e não ativam auditoria. São testes de ordens de lock
específicas, não uma garantia de autenticação real nem uma política de
retenção.
