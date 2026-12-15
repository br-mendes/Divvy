# Revisão de períodos, comprovantes e perfil

## Períodos

1. Mostra o horário de reabertura em Brasília quando o servidor fornece uma data com fuso explícito. Um registro antigo sem data não ganha horário presumido.
2. Antes de reabrir, distingue outro período que se sobrepõe e bloqueios antigos ou manuais que podem continuar.
3. Se o envio não tiver recibo, consulta o histórico, mostra o estado observado e pede conferência antes de permitir nova alteração. A consulta nunca reenvia o comando.

## Comprovantes

4. Identifica o comprovante legado como somente leitura.
5. Exibe o tipo informado, o tamanho e a data quando o fuso puder ser confirmado.
6. Permite buscar por nome e combinar com tipo, mostrando a quantidade filtrada. Um filtro sem resultados não muda os arquivos da despesa.

## Perfil

7. Identifica o tipo de Pix ou o banco na lista e nos controles, sem mostrar chaves ou números de conta.
8. Adapta rótulo e instruções ao tipo da chave e mantém falhas de edição visíveis no formulário.
9. Restitui o foco depois de fechar o formulário ou recarregar uma lista que falhou e distingue erro de lista vazia.

**Impacto:** sem migração, mudança de políticas de acesso, nova configuração ou custo adicional. Nenhuma nova informação bancária é lida na listagem. Os ensaios usam dados fictícios. Os fluxos continuam protegidos pela autenticação, pelas permissões do grupo e pelas regras do Supabase. Se necessário, reverter somente o merge deste lote, preservando as migrações do PR #147.
