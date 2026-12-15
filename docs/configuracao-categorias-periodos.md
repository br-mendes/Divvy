# Configuração do grupo, categorias e histórico de períodos

Base: PR #154 ativo na homologação live, commit `fbb0bb7ebfb6ecf83162e59b138a0739fb51c711`.

- **Grupo fixo:** quando a resposta da gravação não confirma o resultado, uma leitura do próprio grupo recupera o valor salvo. Enquanto não houver confirmação, o formulário impede repetir o envio. Se o valor for diferente, mantém a intenção da pessoa e mostra o estado atual antes de uma nova tentativa.
- **Categorias:** uma resposta genérica não basta para indicar que a edição foi salva. A confirmação precisa corresponder ao grupo, à categoria e à alteração. Se a categoria mudou desde a abertura, o painel pede que a pessoa reveja o valor antes de substituí-lo.
- **Períodos:** o histórico distingue sessão expirada, acesso negado, serviço indisponível e retorno incompleto. Só uma leitura válida do próprio grupo libera ações de fechamento ou reabertura.

Nenhuma migração, alteração de regra de negócio, permissão ou custo adicional. Reversão por PR de revert sem intervenção no banco. A publicação depende de aprovação explícita do SHA testado.

Validação: regressões Node, verificação de tipos/build, smoke HTTP, PostgreSQL descartável e ensaios das telas com dados fictícios em resoluções móvel e desktop.
